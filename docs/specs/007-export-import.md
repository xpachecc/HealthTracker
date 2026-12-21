# 007 — Export (JSON + CSV), JSON import (replace / merge), delete all my data
Status: Draft   ·   Milestone: M1 (v1 Log-first MVP)   ·   Updated: 2026-10-24

Depends on: 001 (Dexie schema, base repository, `backups`/`meta`, FileSink port, recovery screen), 002–006 (all user
tables). Consumed by: every later spec that changes a table (must bump `exportVersion` + add an importer step).
Cross-cutting rules: spec 000 and `docs/ux/000-app-ui.md`.

## Problem
All data lives on one phone (D5). Export is the user's only backup and the way their journal reaches the care team
(D14); a lost or replaced phone, an iOS storage eviction, or a bad update must never cost them their recovery history
(non-negotiable "never lose data"). They need a complete, restorable JSON backup, a readable spreadsheet export,
a safe restore that shows what it will do before doing it, and a way to erase everything.

## Goals / Non-goals
**Goals**
- G1 JSON export of every user table incl. tombstones, with `exportVersion`, round-trip lossless (ADR-0006).
- G2 CSV export: one file per entity, zipped (dependency: **`fflate`**), codes plus labels, readable by a care team.
- G3 JSON import of every past `exportVersion` via a pure upgrade chain, full validation before any write, preview,
  **replace** or **merge**, pre-import snapshot, undo of the last restore.
- G4 "Delete all my data": confirmed, hard, complete (incl. API key), app still works offline afterwards.
- G5 Performance: export JSON < 3 s, import validate + replace < 5 s on the 2-year dataset (ARCHITECTURE §14).

**Non-goals**
- CSV import (CSV is export-only; ADR-0006). Partial/filtered export (date range, per table).
- Encrypted export, cloud backup, sync (future ADRs). Doctor PDF summary (not planned, D14).
- Automatic/scheduled backups or reminders (D15); only the passive "Last backup" text.

## User stories & acceptance criteria

### S1 — As the patient, I want a complete backup file
- [x] AC1: Given `/more/data`, When I tap "Export backup (JSON)", Then an inline "Preparing your file…" state shows and a
  file `healthtracker-backup-<YYYY-MM-DD>.json` (local date of export) is handed to the OS share sheet (Web Share API
  with files when `navigator.canShare({files})` is true) or downloaded otherwise.
- [x] AC2: Given the file, Then it is UTF-8 JSON (2-space indent) matching `ExportEnvelopeV1`: `format:
  'healthtracker-export'`, `exportVersion: 1`, `appVersion`, `dbVersion`, `exportedAt` (Instant), `exportedTz`,
  `includesDeleted: true`, and `tables` with exactly `profile, settings, dietStageEntries, foods, meals, reactions,
  customSymptoms, dailyHealth, exerciseSessions, goals, alerts` (empty arrays allowed), each row as stored incl.
  soft-deleted rows.
- [x] AC3: Given the export, Then it contains no `changes`, `meta`, `drafts`, `secrets`, `backups` or cache data, and
  a test asserts the serialized file never contains the stored API key (or its last 4 characters) nor the key
  `anthropic_api_key`.
- [x] AC4: Given export completes and the share/download resolves, Then `meta.lastExportAt` = now and More/Your data
  show "Last backup: <relative date>"; Given the user cancels the share sheet (`AbortError`), Then `lastExportAt` is
  unchanged and no error is shown.
- [x] AC5: Given the 2-year synthetic dataset, Then the JSON export completes in < 3 s (×3 in CI), building the Blob
  table by table.
- [x] AC6: Given file creation fails, Then "Couldn't create the file. Your data is unchanged. Try again?" is shown.

### S2 — As the patient, I want a spreadsheet export my care team can open
- [x] AC7: Given "Export spreadsheet (CSV)", Then a zip `healthtracker-export-<YYYY-MM-DD>.zip` is produced with
  `fflate` containing `README.txt` and one CSV per entity listed in §Data "CSV files", each with a header row even when
  empty.
- [x] AC8: Given any CSV, Then it is RFC 4180 (comma separator, CRLF, fields quoted when containing comma, quote, CR or
  LF; quotes doubled), UTF-8 with BOM, and soft-deleted rows are excluded.
- [x] AC9: Given a code column (e.g. `symptom_code`), Then a sibling `_label` column holds the English label resolved at
  export time; instants appear as `<name>_utc` (ISO) and `<name>_local` (`YYYY-MM-DD HH:mm` in the entry's `tz`)
  plus `tz`.
- [x] AC10: Given a text cell beginning with `=`, `+`, `-`, `@`, TAB or CR (e.g. a note "-5 pain"), Then it is prefixed
  with `'` to prevent spreadsheet formula injection; numeric columns are never prefixed.
- [x] AC11: Given `meal_items.csv`, Then there is one row per meal item with the meal's columns repeated and derived
  columns `fluid_ml`, `protein_g_eaten`, `fiber_g_eaten`, `stage_at_meal` + label (computed with spec 004 / 003
  functions).
- [x] AC12: Given `README.txt`, Then it states the export date/time and app version, the patient summary (procedure,
  surgery and discharge dates, ostomy, current diet stage), care-team names/roles/phones (D6 "export header"), a list
  of files with one-line descriptions, how derived columns are computed, and the disclaimer "This is a personal
  journal, not a medical record. Patterns are observations, not medical advice."
- [x] AC13: Given CSV export, Then `meta.lastExportAt` is **not** changed (CSV is not a restorable backup).

### S3 — As the patient, I want to restore a backup safely
- [x] AC14: Given "Restore from a backup file" (on `/more/data` or `/welcome`), When I pick a file, Then nothing is
  written until I confirm on the preview screen.
- [x] AC15: Given a file that is not JSON, lacks `format: 'healthtracker-export'`, has a non-integer/`< 1`
  `exportVersion`, or exceeds 50 MB, Then "This file doesn't look like a HealthTracker backup. Nothing was changed."
- [x] AC16: Given `exportVersion` greater than the app's `CURRENT_EXPORT_VERSION`, Then "This backup is from a newer
  version of the app. Update the app, then try again." and nothing changes.
- [x] AC17: Given every golden file `test/fixtures/export/v{1..CURRENT}.json`, When imported, Then each passes the
  upgrade chain and validation (chain tested on every build).
- [x] AC18: Given a file with any invalid record (Zod failure, unknown field, duplicate id within a table, more than one
  live `DailyHealth` per `localDate`, more than one open `DietStageEntry`, a `MealItem.foodId` not present in the
  file's `foods` (replace) or in file ∪ local `foods` (merge), singleton with a wrong id), Then the preview shows
  "This backup has N problems and can't be restored. Nothing was changed." with "Show details" listing up to 100
  problems as `table · row id · field path · rule` (no field values), and Restore is not offered.
- [x] AC19: Given dangling references that readers tolerate (reaction `mealIds` or alert `relatedId` pointing to a
  missing row), Then they appear as warnings in the preview and do not block.
- [x] AC20: Given a valid file, Then the preview shows the file name, "Exported <date> · format v<N>", live counts per
  table (meals, symptoms, check-ins, stage entries, foods, notes & prompts, exercise, goals), the date range of
  entries, warnings, mode choice Replace (default) / Combine, and the checkbox "Save a backup of current data first"
  (default on; hidden when the database has no user rows).
- [x] AC21: Given derived fields in the file (`localDate`, `Meal.foodIds`) differ from recomputation, Then the imported
  rows carry the recomputed values (DATA_MODEL invariant 9).

### S4 — As the patient, I want "Replace" to make this phone match my backup exactly
- [x] AC22: Given Replace with the checkbox on, When I tap Restore, Then first a JSON export of current data is handed
  to the FileSink (S1 flow); if that is cancelled or fails, the restore stops with "Restore cancelled. Nothing was
  changed."
- [x] AC23: Given Replace proceeds, Then an internal snapshot (`backups` row, `reason: 'pre_import'`, current data as an
  `ExportEnvelope`) is written **before** the import transaction (always, independent of the checkbox; ≤ 2 backups
  kept, oldest evicted).
- [x] AC24: Given Replace, Then in one `rw` transaction all user tables are cleared and the file's rows written with
  their original `createdAt`/`updatedAt`/`deletedAt` preserved, `changes` is cleared and one `put` change row per
  imported entity is appended, and `drafts` are cleared (the preview warned "Unsaved drafts will be discarded." when
  drafts exist); `meta.deviceId` and `secrets` are untouched.
- [x] AC25: Given a failure at any point in the transaction, Then the database is exactly as before (atomic) and "Couldn't
  restore. Your data is unchanged." is shown.
- [x] AC26: Given success, Then `import.completed {mode: 'replace'}` is emitted, reconcile runs (seeds ensured per spec
  004, `useCount`/`lastUsedAt` recomputed, goals re-evaluated, red flags only within their recency window), the app
  routes to `/today` (or `/setup/surgery` if the file had no profile — spec 002 AC2; user decision 2026-11-09, Q-007-6) with "Restored. 212 meals, 48 symptoms…".
- [x] AC27: Given an export from this phone imported with Replace, Then a deep-equal of all exported tables before and
  after (ignoring nothing) passes — round trip is lossless.

### S5 — As the patient, I want "Combine" to merge a backup into what's here
- [x] AC28: Given Combine, Then the internal pre-import snapshot is taken and, per table, rows are matched by `id`:
  absent locally → inserted; present → the row with the later `updatedAt` wins as a whole, tie → local kept (LWW,
  `domain/merge/lww.ts`); tombstones participate (a newer incoming `deletedAt` soft-deletes locally).
- [x] AC29: Given an incoming `DailyHealth` with a different `id` but the same `localDate` as a live local row, Then
  the later `updatedAt` wins; the winner's fields are written under the **local** row's `id`; tie → local.
- [x] AC30: Given an incoming Food with no id match but a live local Food with equal (`nameKey`, `brandKey`), Then the
  incoming food is not inserted, all incoming `MealItem.foodId`s and goal `rule.params.foodId`s referencing it are
  rewritten to the local id (and `foodIds` recomputed), `tolerance` + `toleranceUpdatedAt` are taken from the incoming
  food only if its `toleranceUpdatedAt` is later, and `isFavorite` = local OR incoming.
- [x] AC31: Given an incoming CustomSymptom matching a live local one by (`nameKey`, `group`), Then incoming reactions'
  `custom:<id>` codes and `settings.hiddenSymptomCodes` entries are rewritten to the local id.
- [x] AC32: Given merged `dietStageEntries` would violate the invariants (overlaps or not exactly one open entry), Then
  the timeline is rebuilt deterministically (sort live entries by `startedAt`; drop exact duplicates of
  (`stageCode`, `startedAt`) keeping the later `updatedAt`; set each `endedAt` = next `startedAt`; last stays open;
  `direction` re-derived) and the preview warns "Stage history will be combined; N entries adjusted."
- [x] AC33: Given merged live Alerts share a `dedupKey`, Then the one with the earliest `createdAt` stays and the others
  are soft-deleted.
- [x] AC34: Given importing the same file twice with Combine, Then the second import changes nothing (idempotent:
  preview shows "Nothing new to add." and Restore is disabled).
- [x] AC35: Given Combine success, Then `import.completed {mode: 'merge'}` is emitted and reconcile runs as in AC26.

### S6 — As the patient, I want to undo a restore I regret
- [x] AC36: Given a `pre_import` backup exists, Then `/more/data` shows "Undo last restore (<date>)"; When I confirm,
  Then the snapshot payload is loaded into memory, the current data is saved as a new `pre_import` backup (so the undo
  can itself be undone), and the loaded payload is restored with Replace semantics (atomic, AC24–AC25).
- [x] AC37: Given a `pre_migration` backup evicted the `pre_import` one (ring of 2), Then the Undo row is hidden.

### S7 — As the patient, I want to erase everything
- [x] AC38: Given "Delete all my data", Then a sheet explains "This removes every entry, your profile, settings and your
  AI key from this phone. It can't be undone. Consider exporting a backup first." with [Export backup first], a field
  "Type DELETE to confirm" and [Delete permanently] (`--danger`), enabled only when the trimmed input equals `DELETE`
  (case-insensitive).
- [x] AC39: Given confirmation, Then the Dexie database is closed and deleted (`db.delete()` — all tables incl.
  `secrets`, `backups`, `drafts`, `meta`), `localStorage` and `sessionStorage` are cleared, Cache Storage entries not
  owned by the service-worker precache are deleted, and the app reloads to `/welcome`; the app still opens offline.
- [x] AC40: Given other HealthTracker tabs or windows are open (each app instance holds a shared Web Lock and answers a
  BroadcastChannel ping), When I confirm, Then the delete does not start, this tab keeps working, and "Close other
  HealthTracker tabs, then try again. Nothing was deleted." is shown. Given a delete that still gets blocked (a tab
  opened in between; other tabs close their connection on `versionchange`), after 3 s "Your data will be deleted as soon
  as the other HealthTracker tabs are closed. Close them to finish." is shown — an IndexedDB delete can't be cancelled,
  so the app never says "Nothing was deleted" once it started; when it completes, storage and caches are cleared and
  the app reloads to `/welcome`. (Revised 2026-11-10, final v1 review B-1.)
- [x] AC41: Given deletion, Then a fresh open shows no profile, no entries, no key, and `meta.deviceId` is new.

## Data
### Entities touched
All user tables (read/write); infrastructure `backups`, `meta`, `changes`, `drafts`, `secrets` (delete-all only).
Envelope schema: `domain/schemas/export-envelope.ts` (ARCHITECTURE §11.4).

### DATA_MODEL change required
| # | Change | Why |
|---|---|---|
| DM-007-1 | `meta.lastExportAt` semantics fixed to **successful JSON export only**; new infra key `meta.lastImportAt: Instant` | "Last backup" must mean restorable backup |
| DM-007-2 | `backups.reason` keeps `'pre_migration' \| 'pre_import'`; add `backups.label?: string` (file name / export date shown in "Undo last restore") — infra, never exported | AC36 |
| DM-007-3 | New doc `docs/platform/EXPORT_FORMAT.md` (DATA_MODEL §7 promise) generated from this spec during build | format reference for care team / future versions |
No user-entity changes. Schema/field changes introduced by 004–006 (DM-004-*, DM-005-*, DM-006-*) are part of
`exportVersion 1` because they land before first release.

### Versioning rules (ADR-0006)
- `CURRENT_EXPORT_VERSION = 1`. Any change to an exported table's shape (added/renamed/removed field, code change)
  bumps it and adds `application/transfer/importers/v{N}-to-v{N+1}.ts` (pure, total, tested with a golden file).
- Upgrade chain: `upgrade(envelope) = steps.slice(envelope.exportVersion - 1).reduce((e, f) => f(e), envelope)`.
- Validation uses the **current** strict Zod schemas after the chain (unknown fields are errors — Q-007-2).
- Golden files are never edited or deleted.

### CSV files (zip root)
| File | Rows | Key columns (besides `id`, `created_at_utc`, `updated_at_utc`) |
|---|---|---|
| `README.txt` | — | AC12 content |
| `profile.csv` | 0–1 | `procedure_type`(+label), `procedure_other`, `surgery_date`, `discharge_date`, `ostomy`(+label), `ostomy_temporary`, `planned_reversal_date`, `allergies`, `intolerances`, `preferences` (`;`-joined) |
| `care_team.csv` | n | `name`, `role`, `phone` |
| `settings.csv` | key/value rows | `key`, `value` (units, linking window, modules, hidden symptoms; never secrets) |
| `diet_stages.csv` | per entry | `stage_code`(+label), `stage_order`, `started_at_utc/_local`, `ended_at_utc/_local`, `direction`, `duration_days` (derived), `notes` |
| `foods.csv` | per food | `name`, `brand`, `category`(+label), `tags`, `default_unit`, `default_quantity`, `default_preparation`, `is_fluid_default`, `ml_per_unit`, `earliest_stage`(+label), `protein_g_per_unit`, `fiber_g_per_unit`, `tolerance`(+label), `tolerance_updated_at_utc`, `is_favorite`, `hidden`, `times_eaten` (derived), `is_builtin` (`seedKey` present) |
| `meal_items.csv` | per item | `meal_id`, `item_id`, `eaten_at_utc/_local`, `tz`, `local_date`, `meal_type`(+label), `food_id`, `food_name`, `brand`, `preparation`(+label), `preparation_other`, `quantity`, `unit`(+label), `percent_eaten`, `protein_g`, `fiber_g`, `is_fluid`, `ml_per_unit`, `fluid_ml`*, `protein_g_eaten`*, `fiber_g_eaten`*, `stage_at_meal`(+label)*, `meal_notes` |
| `reactions.csv` | per reaction | `observed_at_utc/_local`, `tz`, `local_date`, `entry_group_id`, `symptom_code`(+label), `symptom_group`(+label), `severity`, `link_status`* (`linked\|not_food_related`), `not_food_related`, `meal_ids`, `pain_location`(+label), `vomit_count`, `onset_minutes`, `duration_minutes`, `notes` |
| `custom_symptoms.csv` | per symptom | `name`, `group`(+label), `hidden` |
| `daily_health.csv` | per date | spec 006 §Export list incl. derived `fluid_ml_auto`*, `fluid_ml_effective`*, `meals_count`*, `weight_kg`*, `temperature_c`* |
| `exercise_sessions.csv` | per session (v2; header only in v1) | spec 008 defines columns |
| `goals.csv` | per goal (v2; header only in v1) | spec 009 defines (its list: rule as `rule_kind`, `metric_id`, `params_json`, …; no `rule_json` — aligned per plan 007-B4, 2026-11-09) |
| `alerts.csv` | per alert | `kind`(+label), `source`, `status`, `read_at_utc`, `message`, `rule_id`, `stage_code`(+label), `related_type`, `related_id`, `related_parent_id`, `supersedes_id` |
`*` = derived at export time, documented in README. Booleans `true/false`; arrays `;`-joined; empty = absent.

### Indexes
None new. Export reads tables in full (`all({includeDeleted: true})`).

### Migration needs
None for this spec. It defines the procedure every later schema change must follow (importer step + golden file +
Dexie upgrade per ADR-0011).

## Behavior & rules

**B1 — Export pipeline** (`ExportService.exportJson()`): open a read transaction over all user tables → serialize
envelope header → for each table `JSON.stringify` rows into Blob parts (keeps peak memory ~1 copy) → `FileSink.save
({ name, mime: 'application/json', blob })`. No network. File names never contain health data.

**B2 — CSV pipeline** (`ExportService.exportCsv()`): read live rows → map with `application/transfer/csv/<table>.ts`
column definitions (code → label via feature `strings.ts` resolved through an injected `LabelResolver`, derived
columns via domain functions) → `fflate.zipSync({ 'meal_items.csv': strToU8(bom + csv), … }, { level: 6 })` →
FileSink (`application/zip`). Dependency decision: **`fflate`** (MIT, ~8 kB gz for zip only, no deps, sync + async,
works offline, tree-shakable); lazily imported on first CSV export so it isn't in the initial bundle. Rejected:
JSZip (~30 kB+, Promise-heavy), hand-rolled STORE zip (CRC + format edge cases not worth owning), multiple separate
CSV downloads (iOS share sheet handles one file at a time poorly).

**B3 — Import pipeline** (`ImportService`, all pure until commit):
1. `readFile` (≤ 50 MB) → `JSON.parse` (failure → invalid file).
2. `detect`: `format` + `exportVersion` checks (AC15/AC16).
3. `upgrade` chain to current.
4. `normalize`: recompute `localDate` (instant + tz), `Meal.foodIds`; strip nothing.
5. `validate`: strict Zod per row + cross-row checks (AC18) → `{ errors[], warnings[] }`; any error → stop.
6. `plan(mode, local)`: compute inserts/updates/remaps/adjustments and counts for the preview; for Combine run
   `domain/merge` (LWW, natural keys, food/symptom remap, stage-timeline rebuild, alert dedup) — pure, testable.
7. Preview → user confirms.
8. Optional user-facing backup export (checkbox) → internal `backups` snapshot (always).
9. `commit(plan)`: single `rw` transaction over user tables + `changes` + `drafts` (replace) via repository
   `bulkUpsert(rows, { preserveTimestamps: true })`; change rows appended by the base repository.
10. After commit: `meta.lastImportAt`, emit `import.completed`, reconcile.
Budget: validate + replace < 5 s on the 2-year dataset; Combine < 8 s.

**B4 — Merge details** (`domain/merge/`): `lww(local, incoming)` = incoming if `incoming.updatedAt > local.updatedAt`
else local (ADR-0003: tie-break by `deviceId` is for sync; import ties keep local). Singletons (`profile`, `settings`)
merge by fixed id with LWW on the whole row. Seed foods share fixed ids across installs (spec 004 DM-004-7), so they
merge by id. Merged rows written with the winner's timestamps; rows modified by remap/rebuild get `updatedAt = now`.

**B5 — Snapshots.** `db/snapshot.ts` writes `{ id, createdAt, reason: 'pre_import', fromDbVersion, label, payload }`;
ring of 2 across reasons. Snapshot failure (quota) → abort the import with "Not enough space to make a safety copy.
Free some space or export a backup, then try again. Nothing was changed."

**B6 — Delete all** (`DataService.deleteAll()`): check for other open app tabs (TabPresence: shared Web Lock per
instance, BroadcastChannel ping fallback) and stop if any (AC40) → `db.close()` → `Dexie.delete(name)` → clear `localStorage`,
`sessionStorage` → delete Cache Storage keys that are not Workbox precache caches (none are expected; privacy rule
forbids data caches) → `location.replace('/welcome')`. The precached app shell is kept so the app keeps working
offline (per ARCHITECTURE §12 rev 2, Q-007-3). Persistent-storage permission cannot be revoked
and is left as is.

**B7 — Edge cases.**
- Import from `/welcome` on an empty database: no snapshot or backup checkbox (nothing to save); Replace only.
- Import file containing `settings` with an unknown `modules` key from a newer build: rejected by strict validation
  unless the exportVersion step handles it.
- Timezone: `exportedTz` is informational; rows keep their own `tz`.
- Very large notes/text: within schema limits; CSV quoting handles newlines.
- Offline: export/import/delete all work fully offline.
- Recovery screen (ADR-0011) reuses `buildEnvelope()` over a version-less raw open; its export carries the on-disk
  `dbVersion` and the current `exportVersion` only if shapes match, else the raw rows with `exportVersion` of the
  on-disk schema.

## UX notes
Authoritative: `docs/ux/000-app-ui.md` §5 F9, §6.1 (`/welcome` restore link), §6.12 `/more/data` (export, preview,
delete-all sheet), §7 (error states), §11 D-20. Routes: `/more/data` (import preview and delete confirm are sheets/
sub-states, no new routes; nothing about file contents in the URL).
Copy deltas (UX doc to be updated): merge option reads **"Combine with what's here (newer version of each entry
wins)"** instead of "Add to what's here (skip duplicates)" — ADR-0006 LWW semantics win over D-20's wording;
"Undo last restore" row added; preview problem list and "Unsaved drafts will be discarded." added; data screen adds a
`meta` line under the export buttons: "Exported files contain your health information in readable form. Share them
only with people you trust."

## Safety & privacy
- Export only on explicit user action; no automatic export, upload, or network (`health-data-privacy.md`). The
  Anthropic origin is not involved.
- Secrets are never exported (AC3); "Delete all my data" removes the API key (privacy rule, ADR-0012).
- Files are plain text by design (ADR-0006); the UI warns before sharing. Encrypted export → future ADR.
- Error details show table/id/path/rule only — never field values — and are never logged to the console.
- CSV formula-injection guard (AC10).

## Technical Design
Baseline: ARCHITECTURE §11.2 (repository bulk path), §11.3 (snapshots, recovery), §11.4 (export/import), §12
(tombstones, delete-all), §14 (budgets); ADR-0003, 0006, 0011, 0012.

**Domain (pure)**
| Module | Exports |
|---|---|
| `domain/schemas/export-envelope.ts` | `ExportEnvelopeV1Schema`, `CURRENT_EXPORT_VERSION` |
| `domain/merge/lww.ts` | `lww(local, incoming)` |
| `domain/merge/plan.ts` | `planReplace(env)`, `planMerge(env, local): MergePlan` (natural keys, remaps, stage rebuild, alert dedup) |
| `domain/merge/validate.ts` | `crossValidate(env, local?, mode): { errors: ImportProblem[]; warnings: ImportProblem[] }` |
| `domain/diet/history-invariants.ts` | `rebuildTimeline(entries)` (shared with spec 003) |

**Application** (`application/transfer/`)
```ts
// illustrative
interface ExportService { exportJson(): Promise<ExportResult>; exportCsv(): Promise<ExportResult>; buildEnvelope(): Promise<ExportEnvelope> }
interface ImportService {
  inspect(file: File, mode: 'replace' | 'merge'): Promise<ImportPreview | ImportRejection>;  // steps 1–6, no writes
  commit(preview: ImportPreview, opts: { userBackupFirst: boolean }): Promise<ImportOutcome>; // steps 8–10
  undoLastRestore(): Promise<ImportOutcome>;
}
interface DataService { deleteAll(): Promise<void> }
type ImportProblem = { table: TableName; rowId?: string; path: string; rule: string };     // no values
```
Importers: `application/transfer/importers/index.ts` exports the ordered step list (empty for v1). CSV column maps:
`application/transfer/csv/*.ts`. Ports: `FileSink` (`save(file): Promise<'shared' | 'downloaded' | 'cancelled'>`),
`FilePicker` (`pick(accept): Promise<File | undefined>`), `LabelResolver`. Infra: `infra/file-sink.ts` (Web Share /
anchor download + `URL.revokeObjectURL`), `infra/file-picker.ts`.

**Repositories**: base `bulkUpsert(rows, {preserveTimestamps})`, `clearAll(tables)` (used only by ImportService and
DataService inside a UnitOfWork), `all({includeDeleted: true})`.

**Events**: emits `import.completed {mode}`; handlers: goals `reevaluateAll`, reconcile (seeds, food usage recompute,
red flags within recency window). No events for export or delete-all (delete-all reloads the app).

**Dependency**: add `fflate` (lazy-loaded). Note in PR per coding standards.

## Test plan
| ID | Level | Case | ACs |
|---|---|---|---|
| T1 | E2E | Export backup → download/share stub receives file with expected name | AC1 |
| T2 | Export | envelope shape, all tables present, tombstones included | AC2 |
| T3 | Privacy | export never contains secrets/key substrings/infra tables | AC3 |
| T4 | Service | `lastExportAt` set on success, unchanged on cancel/CSV | AC4, AC13 |
| T5 | Perf | JSON export < 3 s ×3 on 2-year dataset | AC5 |
| T6 | Service + RTL | sink failure copy | AC6 |
| T7 | Export | zip contents list, headers on empty tables, `fflate` round-trip unzip | AC7 |
| T8 | Unit | CSV encoder: quoting, CRLF, BOM, newlines in notes; deleted rows excluded | AC8 |
| T9 | Unit | label columns, `_utc`/`_local` with tz incl. DST | AC9 |
| T10 | Unit | formula-injection prefix on text only | AC10 |
| T11 | Unit | `meal_items.csv` derived columns match spec-004 functions | AC11 |
| T12 | Unit | README content (care team, disclaimer, file list) | AC12 |
| T13 | Service | no write before confirm (spy on repositories) | AC14 |
| T14 | Unit | invalid file variants, > 50 MB | AC15 |
| T15 | Unit | newer `exportVersion` refused | AC16 |
| T16 | Import | every golden file imports; chain runs | AC17 |
| T17 | Unit | each cross-row error type; problem list has no values; max 100 | AC18 |
| T18 | Unit | dangling reaction/alert refs → warnings | AC19 |
| T19 | RTL | preview counts, date range, default mode, checkbox visibility | AC20 |
| T20 | Unit | derived recomputation (`localDate` wrong in file, `foodIds` stale) | AC21 |
| T21 | Service | user backup first; cancel aborts | AC22 |
| T22 | Service | snapshot before tx; ring of 2 | AC23, AC37 |
| T23 | Service | replace tx: timestamps preserved, changes rebuilt, drafts cleared, deviceId/secrets untouched | AC24 |
| T24 | Service | injected failure mid-tx → DB deep-equals pre-state | AC25 |
| T25 | Service | event + reconcile + routing/no-profile → `/setup/surgery` | AC26, AC35 |
| T26 | Import | round-trip deep-equal (export → wipe → replace → export) | AC27 |
| T27 | Unit | LWW incl. tombstones and ties | AC28 |
| T28 | Unit | DailyHealth natural-key merge keeps local id | AC29 |
| T29 | Unit | food remap rewrites items/goal params; tolerance by `toleranceUpdatedAt`; favorite OR | AC30 |
| T30 | Unit | custom symptom remap incl. hidden codes | AC31 |
| T31 | Unit | stage timeline rebuild cases (overlap, two open, duplicates) | AC32 |
| T32 | Unit | alert dedup after merge | AC33 |
| T33 | Service | merge idempotency | AC34 |
| T34 | Service + RTL | undo last restore; hidden when evicted | AC36, AC37 |
| T35 | RTL | delete sheet gating (`delete`, ` DELETE `, `DELET`) | AC38 |
| T36 | E2E | delete all → `/welcome`, reopen offline works, IndexedDB empty, key gone, new deviceId | AC39, AC41 |
| T37 | Service | other tabs detected → nothing started; blocked delete → pending after 3 s, completes when the other connection closes | AC40 |
| T38 | E2E offline | export, import, delete all with `setOffline(true)`; no network requests | Safety |
| T39 | Lint/bundle | `fflate` not in initial chunk | B2 |

## Open questions
| # | Question | Owner | Resolution |
|---|---|---|---|
| Q-UX-8 | CSV shape | spec 007 | **Resolved**: per-entity CSVs in one zip via `fflate`. |
| Q-007-1 | **Conflict**: UX D-20 "Add to what's here (skip duplicates)" vs ADR-0006 LWW merge. Spec follows ADR (newer wins) and changes the copy. Confirm with user. | User / UX | |
| Q-007-2 | Strict validation rejects unknown fields (no silent data loss, but a hand-edited or newer-build file is refused). Alternative: strip + warn. | Architect | **Architect ruling:** strict (ADR-0006 amended). |
| Q-007-3 | **Conflict**: ARCHITECTURE §12 says delete-all purges SW caches; purging the precache would break offline use. Spec keeps the precache (it holds no data). Update ARCHITECTURE. | Architect | **Architect ruling:** accepted — keep precache; ARCH §12 updated. |
| Q-007-4 | Should the CSV README include patient identity details (procedure, dates) and care-team phones by default, or behind a toggle at export? | User | Proposed: included (D6 says export header) |
| Q-007-5 | Should `/welcome` restore allow Combine (it's always an empty DB → equivalent to Replace)? | UX | Proposed: Replace only |
| Q-007-6 | **Conflict**: where a restore whose file has no profile lands — spec 002 AC2 `/setup/surgery` vs this spec's AC26 `/welcome` (002 impact report). | User | **User decision 2026-11-09:** `/setup/surgery` (spec 002 AC2 wins); AC26/T25 updated; implemented by the task owning the landing (plan 007 C4/D3). |
| Q-007-7 | An imported profile with `ostomyTemporary` / `plannedReversalDate` but no `ostomy` value (002 impact report): reject, normalize or accept? | User | **User decision 2026-11-09:** accept as is (consistent with the existing `PatientProfileSchema` rule); covered by a validation test (`domain/merge/validate.test.ts`). |
