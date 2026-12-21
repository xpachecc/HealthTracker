# Export format
Updated: 2026-11-09 (spec 007) · Source of truth: `src/domain/schemas/export-envelope.ts`, `src/application/transfer/`
· Decisions: ADR-0006 (rev 2), spec 007 · Data model: DATA_MODEL §7

HealthTracker writes two kinds of files, both only when the user taps an export button (no automatic export, no
network):

| File | Purpose | Restorable |
|---|---|---|
| `healthtracker-backup-<YYYY-MM-DD>.json` | Complete backup, every user table incl. deleted rows | Yes (Replace or Combine) |
| `healthtracker-export-<YYYY-MM-DD>.zip` | Spreadsheet export for the user or care team: `README.txt` + one CSV per entity | No (CSV is export-only) |

The date is the local date of the export. File names never contain health data. Both files hold health information
in plain text; the data screen says so before sharing. Encrypted export would need a new ADR.

## 1. JSON backup — `exportVersion 1`
UTF-8 JSON, 2-space indent, built one table at a time (`envelopeJsonParts`).

```jsonc
{
  "format": "healthtracker-export",   // fixed
  "exportVersion": 1,                 // CURRENT_EXPORT_VERSION; bumps only when an exported shape changes
  "appVersion": "1.0.0",
  "dbVersion": 1,                     // Dexie version at export (informational)
  "exportedAt": "2026-10-25T17:00:00.000Z",
  "exportedTz": "America/Chicago",    // informational; rows keep their own `tz`
  "includesDeleted": true,
  "tables": {
    "profile": [], "settings": [], "dietStageEntries": [], "foods": [], "meals": [], "reactions": [],
    "customSymptoms": [], "dailyHealth": [], "exerciseSessions": [], "goals": [], "alerts": []
  }
}
```

- `tables` has **exactly** these 11 keys (empty arrays allowed). Each row is the stored entity as defined in
  DATA_MODEL §3 — including soft-deleted rows (`deletedAt`), seed foods (fixed ids), and Alerts with their rendered
  `message` snapshot.
- **Never exported:** `changes`, `meta` (incl. `deviceId`, `lastExportAt`, `seedVersion`, `onboardingStep`), `drafts`,
  `secrets` (the AI key), `backups`, caches. A test scans every export for the key, its last 4 characters and
  `anthropic_api_key`.
- `meta.lastExportAt` ("Last backup") is set only when a JSON backup was shared or downloaded — never by a cancelled
  share sheet or a CSV export.

## 2. Import pipeline
`ImportService.inspect(file, mode)` writes nothing; `commit` writes only after the user confirms the preview.

1. Read the file (≤ 50 MB, else "doesn't look like a HealthTracker backup").
2. `detect`: JSON object, `format = "healthtracker-export"`, integer `exportVersion ≥ 1`; above
   `CURRENT_EXPORT_VERSION` → "This backup is from a newer version of the app…".
3. `upgrade`: `steps.slice(exportVersion − 1)` from `application/transfer/importers/` (empty in v1).
4. `normalize`: recompute `localDate` (instant + `tz`) for meals, reactions, exercise sessions and `Meal.foodIds`.
5. `crossValidate` (strict — unknown fields are errors): Zod per row; duplicate id per table; > 1 live `DailyHealth`
   per `localDate`; > 1 open `DietStageEntry`; a `MealItem.foodId` missing from the file's foods (Replace) or file ∪
   device foods (Combine); a singleton with a wrong id. Problems list `table · row id · field path · rule` only —
   never values — up to 100, with the total. Dangling reaction `mealIds` / alert `relatedId` are warnings.
6. Plan: **Replace** writes the file as is. **Combine** (`domain/merge/`) matches rows by `id` — absent → insert,
   present → the later `updatedAt` wins as a whole row, tie → the device's row; tombstones take part. Singletons by
   fixed id. A live `DailyHealth` for a date the device already has merges onto the device's row id. Foods matched by
   (`nameKey`, `brandKey`) and custom symptoms by (`nameKey`, `group`) are not duplicated; references are rewritten
   (`MealItem.foodId` + `foodIds`, goal `rule.params.foodId`, `custom:<id>` codes in reactions and
   `settings.hiddenSymptomCodes`); tolerance comes from the file only if its `toleranceUpdatedAt` is later; favorite
   = either. A merged stage history that breaks the invariants is rebuilt ("N entries adjusted"); live alerts sharing
   a `dedupKey` keep the earliest. Rows changed by these steps get `updatedAt = now`. A second Combine of the same
   file changes nothing ("Nothing new to add.").
7. Commit: optional user-facing JSON backup first (checkbox, default on); an internal `pre_import` snapshot in
   `backups` (always; ring of 2 with `pre_migration`; "not enough space" stops the restore); then **one** `rw`
   transaction (Replace also clears `changes` and `drafts` and rebuilds one `put` change row per row; `meta.deviceId`
   and `secrets` untouched). Any failure rolls everything back.
8. After commit: `meta.lastImportAt`; the landing route (`/today`, or `/setup/surgery` when the file has no profile);
   event `import.completed {mode}` → reconcile (stage-history repair, seed foods, food `useCount`/`lastUsedAt` from
   live meals, check-in red flags of the last 3 days; goals from spec 009).
9. "Undo last restore" restores the newest `pre_import` snapshot the same way (after saving the current data as a new
   `pre_import` snapshot, so the undo can be undone). It disappears when a `pre_migration` snapshot evicts it.

## 3. Spreadsheet zip
`fflate` builds the zip (level 6), loaded on first use so it is not in the initial bundle. Every CSV is RFC 4180:
comma, CRLF, fields quoted when they contain a comma, quote, CR or LF (quotes doubled), UTF-8 with BOM, a header row
even when empty. Deleted rows are left out. Conventions:

- Code columns have a sibling `<name>_label` with the English label at export time.
- Instants: `<name>_utc` (ISO, as stored) and, where listed, `<name>_local` (`YYYY-MM-DD HH:mm` in the row's `tz`) plus
  a `tz` column.
- Lists are `;`-joined; booleans `true` / `false`; empty = absent.
- Text cells starting with `=`, `+`, `-`, `@`, TAB or CR get a leading `'` (formula-injection guard); numbers never do.

| File | One row per | Columns |
|---|---|---|
| `README.txt` | — | export date/time (device zone) and app version; disclaimer "This is a personal journal, not a medical record. Patterns are observations, not medical advice."; patient summary (procedure, surgery and discharge dates, ostomy, current diet stage); care team (name — role — phone); file list; computed-column notes |
| `profile.csv` | profile (0–1) | `id, created_at_utc, updated_at_utc, procedure_type(+_label), procedure_other, surgery_date, discharge_date, ostomy(+_label), ostomy_temporary, planned_reversal_date, allergies, intolerances, preferences` |
| `care_team.csv` | care-team member | `id, name, role, phone` |
| `settings.csv` | setting | `key, value` — `units.weight`, `units.temperature`, `units.fluid`, `units.distance`, `reaction_window_minutes`, `modules.<id>` per override, `hidden_symptom_codes`. Never AI or key fields |
| `diet_stages.csv` | stage entry | base + `stage_code(+_label), stage_order, started_at_utc/_local, ended_at_utc/_local, tz, direction, duration_days*, notes` |
| `foods.csv` | food | base + `name, brand, category(+_label), tags, default_unit, default_quantity, default_preparation, is_fluid_default, ml_per_unit, earliest_stage(+_label), protein_g_per_unit, fiber_g_per_unit, tolerance(+_label), tolerance_updated_at_utc, is_favorite, hidden, times_eaten*, is_builtin` |
| `meal_items.csv` | meal item | `meal_id, item_id, created_at_utc, updated_at_utc, eaten_at_utc/_local, tz, local_date, meal_type(+_label), food_id, food_name, brand, preparation(+_label), preparation_other, quantity, unit(+_label), percent_eaten, protein_g, fiber_g, is_fluid, ml_per_unit, fluid_ml*, protein_g_eaten*, fiber_g_eaten*, stage_at_meal(+_label)*, meal_notes` |
| `reactions.csv` | symptom | base + `observed_at_utc/_local, tz, local_date, entry_group_id, symptom_code(+_label; a custom symptom's name), symptom_group(+_label), severity, link_status*, not_food_related, meal_ids, pain_location(+_label), vomit_count, onset_minutes, duration_minutes, notes` |
| `custom_symptoms.csv` | custom symptom | base + `name, group(+_label), hidden` |
| `daily_health.csv` | check-in date | base + `local_date, overall, energy, pain, mood, appetite, sleep_hours, sleep_quality(+_label), bm_count, bristol_type, gas_passed, ostomy_emptyings, ostomy_consistency(+_label), ostomy_volume_ml, weight_value, weight_unit, weight_kg*, temperature_value, temperature_unit, temperature_c*, fluid_ml_auto*, fluid_ml_override, fluid_ml_effective*, meals_count*, notes` |
| `exercise_sessions.csv` | — (header only in v1) | spec 008 list: `id, local_date, started_at, tz, activity, activity_label, custom_activity, duration_minutes, intensity, intensity_label, steps, distance_value, distance_unit, pain_during, pain_after, felt_tags, felt_tags_labels, felt_notes, source` |
| `goals.csv` | — (header only in v1) | spec 009 list: `id, title, type, type_label, rule_kind, metric_id, params_json, comparator, target, required_days, window_days, days, start_date, end_date, status, status_label, met_at, evidence_count, ended_by, archived_at, notes` |
| `alerts.csv` | note or prompt | base + `kind(+_label), source, status, read_at_utc, message, rule_id, stage_code(+_label), related_type, related_id, related_parent_id, supersedes_id` |

"base" = `id, created_at_utc, updated_at_utc`. `*` = computed at export with the same domain functions the app uses:
`fluid_ml` (`itemFluidMl`), `protein_g_eaten` / `fiber_g_eaten` (per-item term of the daily totals), `stage_at_meal`
(`stageAt` over the current history), `link_status` (`linked | not_food_related`), `fluid_ml_auto` / `_effective`,
`meals_count`, `weight_kg` / `temperature_c` (`domain/units/convert.ts`), `duration_days` (calendar days in the device
zone, the open stage up to the export), `times_eaten` (meals in which the food was eaten, spec 004 B10).

## 4. Delete all
"Delete all my data" first checks for other open app tabs (each instance holds a shared Web Lock
`healthtracker-open`; BroadcastChannel `healthtracker-tabs` ping where Web Locks are missing) and starts nothing if
any are open. A delete that still gets blocked is reported as pending: IndexedDB can't cancel it, so it completes when
the other tab closes, then clears storage and caches and reloads to `/welcome`.

## 5. Versioning procedure (for later specs)
1. Any change to an exported table's shape (field added, renamed or removed; a code changed) bumps
   `CURRENT_EXPORT_VERSION` and adds `application/transfer/importers/v{N}-to-v{N+1}.ts` (pure, total) to
   `IMPORTER_STEPS`.
2. Add a golden file `src/test/fixtures/export/v{N+1}.json`. `golden.test.ts` runs every `v*.json` through detect →
   upgrade → normalize → validate on every build.
3. **Golden files are never edited or deleted after the v1 release** (`.claude/rules/testing.md`; 005 review SF-2):
   a new shape or new coverage goes in a new file. The combined v1 file is `v1-full.json`.
4. Update the CSV column map in `application/transfer/csv/`, this document, DATA_MODEL and SCHEMA_HISTORY.
5. A Dexie change also needs its own version, upgrade function and migration tests (ADR-0011).

## 6. Dependency
`fflate` 0.8.3 (MIT, zip only, no dependencies, works offline, lazy-loaded) — chosen over JSZip (larger,
Promise-heavy) and a hand-written STORE zip (spec 007 B2). `scripts/check-bundle-chunks.test.ts` proves it stays out of
the initial bundle.
