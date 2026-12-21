# Schema history
Updated: 2026-11-09 (specs 001–007)

One entry per Dexie version and per `exportVersion`. Versions are append-only (ADR-0011): a released version's
`stores` strings, table names and number never change; any change is a new version with an upgrade function, a
pre-migration snapshot, a previous-version fixture test and a full-chain test (`.claude/rules/data-model.md`).

| Dexie version | IndexedDB version | exportVersion | Date | Spec | Summary |
|---|---|---|---|---|---|
| 1 | 10 | 1 | 2026-10-24 | [001](../specs/001-project-scaffold.md) | Initial schema: all 16 tables known through v3 except caches |

## Version 1 — initial schema (spec 001)
- **Code:** `src/db/versions/v1.ts` (`DB_NAME = 'healthtracker'`, `version = 1`, `stores`), `src/db/database.ts`
  (`HealthDb`). No upgrade function (initial create). Dexie stores version 1 as IndexedDB version 10.
- **Tables and indexes** (exactly DATA_MODEL §4):

  | Table | Dexie schema |
  |---|---|
  | `profile` | `id, updatedAt` |
  | `settings` | `id` |
  | `dietStageEntries` | `id, startedAt, updatedAt` |
  | `foods` | `id, nameKey, tolerance, lastUsedAt, seedKey, updatedAt` |
  | `meals` | `id, eatenAt, localDate, *foodIds, updatedAt` |
  | `reactions` | `id, observedAt, localDate, *mealIds, updatedAt` |
  | `customSymptoms` | `id, nameKey, updatedAt` |
  | `dailyHealth` | `id, localDate, updatedAt` |
  | `exerciseSessions` | `id, startedAt, localDate, updatedAt` |
  | `goals` | `id, status, updatedAt` |
  | `alerts` | `id, createdAt, status, kind, refinementStatus, [relatedType+relatedId], updatedAt` |
  | `changes` | `++seq, [entity+entityId], at` |
  | `meta` | `key` |
  | `drafts` | `key, updatedAt` |
  | `secrets` | `key` |
  | `backups` | `id, createdAt` |

- **First open** (`src/db/open.ts`): creates the `settings` row (locale display units, theme `system`, linking window
  360 min, `modules: {}`, AI off) with its `changes` row, and `meta.deviceId` (UUID v4) + `meta.dbCreatedAt`;
  idempotent on later opens.
- **Entity shapes:** `Settings` is final for 001 (`theme` added per OQ-001-1; `dayCounters` arrives with spec 002 as a
  non-indexed field — no version bump). `PatientProfile` is a stub (fixed id `"patient-profile"`,
  `onboardingCompletedAt?`), finalised by 002. All other entity schemas are `BaseEntitySchema` stubs finalised by
  their owner specs (non-indexed fields only, so no Dexie bump before release).
- **exportVersion 1:** envelope `ExportEnvelopeV1Schema` (`src/domain/schemas/export-envelope.ts`), built by
  `src/domain/transfer/build-envelope.ts`; contains only the 11 user tables, including tombstones.
- **Golden fixtures (kept forever):** `src/test/fixtures/db/v1-empty.json` (checked against `stores`),
  `src/test/fixtures/export/v1-minimal.json` (settings only; equals the builder's output).
- **Migration safety proven** with a test-only chain: `src/test/fixtures/db/v0-test.json` is a fake Dexie version 0.5
  upgraded to v1 — the snapshot is written to `backups` before the upgrade, at most 2 backups are kept, and a
  throwing upgrade leaves the old database readable through `src/db/recovery.ts` (`src/db/snapshot.test.ts`).
- **Spec 002 (no Dexie bump, `exportVersion` stays 1):** `PatientProfile` finalised (`src/domain/schemas/patient-profile.ts`:
  optional clinical fields, `CareTeamMember`, lists default `[]`); `Settings.dayCounters {sinceSurgery, atHome}`
  added as a non-indexed field with default `{true, true}`, so rows and envelopes without it parse unchanged (the golden
  `v1-minimal.json` is kept as is and parses to the default). New `meta` keys `onboardingStep` (0–5) and
  `ui.dismissedCards` (infrastructure, never exported). No index changed. New golden fixtures:
  `src/test/fixtures/export/v1-profile-partial.json` (skipped steps) and `v1-profile-full.json`.
- **Spec 003 (no Dexie bump, `exportVersion` stays 1):** `DietStageEntry` finalised (`src/domain/schemas/diet-stage-entry.ts`: `stageCode` enum of the 7 persistent codes, `startedAt`, `endedAt?` with `endedAt > startedAt`, derived `direction` start|advance|regress|change, `notes?` ≤ 2,000 trimmed). Existing indexes `startedAt`, `updatedAt` only; no new field on any other entity (meals derive their stage with `stageAt`). History invariants are enforced by the service, not the schema. New golden fixture `src/test/fixtures/export/v1-stage-history.json` (a regress, a same-stage repeat, a tombstone).
- **Spec 004 (no Dexie bump, `exportVersion` stays 1):** `Food`, `Meal`/`MealItem` and `Alert` finalised
  (`src/domain/schemas/food.ts`, `meal.ts`, `alert.ts`) including DM-004-1..7, all pre-release and non-indexed:
  `Food.hiddenAt?` (DM-004-1), `Food.mlPerUnit?` > 0 ≤ 2,000 only for piece/serving/bites/sips (DM-004-2),
  `MealItem.mlPerUnit?` same bounds, count units only (DM-004-3), preparation code `as_is` (DM-004-4), the 13
  `FoodCategory` codes (DM-004-5), the 22 `FoodTag` codes or `custom:<slug>` (DM-004-6), and seed foods with fixed UUIDs
  per `seedKey` (`src/domain/reference/seed-foods.ts`, `SEED_VERSION = 1`, 52 rows, DM-004-7). Strict schemas;
  `Meal.localDate`/`foodIds` are derived by `MealsRepository` on every write and on `bulkUpsert` (import). Existing
  indexes only (`foods.nameKey|tolerance|lastUsedAt|seedKey`, `meals.eatenAt|localDate|*foodIds`,
  `alerts.[relatedType+relatedId]|status`). New `meta` key `seedVersion` (infrastructure, never exported), written by
  `FoodSeedService` (reconcile on `app.started` and `import.completed`). New golden fixture
  `src/test/fixtures/export/v1.json` (seed, branded and hidden foods; a 3-item meal with `as_is`, `other` +
  `preparationOther`, `percentEaten`, `mlPerUnit`; a stage and a constraint alert), checked by
  `src/application/transfer/golden-v1-004.test.ts`.
- **Spec 005 (no Dexie bump, `exportVersion` stays 1):** `Reaction` and `CustomSymptom` finalised
  (`src/domain/schemas/reaction.ts`, `custom-symptom.ts`) with DM-005-1..8, all pre-release and non-indexed:
  `entryGroupId?` (DM-005-1), `vomitCount?` 1–50 only on `upper_gi.vomiting` (DM-005-2), symptom code
  `pain_site.bleeding` (DM-005-3; 19 built-in codes in `src/domain/reference/symptoms.ts`), the 9 `PainLocation` codes
  incl. `stoma` (DM-005-4; also used for the bleeding location), `Settings.hiddenSymptomCodes` default `[]` (DM-005-5),
  `.superRefine` rules — `notFoodRelated ⇔ mealIds = []`, ≤ 10 distinct meal ids, `painLocation` only on `pain_site.*`,
  `vomitCount` only on vomiting, built-in `symptomGroup` must match the code (DM-005-6), linking window UI values
  240/360/480/720 with the 60–1440 schema range kept (DM-005-7), and `notFoodRelated` replacing `linkUnsure`
  (DM-005-8). `CustomSymptom` = `name` 1–60, `nameKey`, `group`. Existing indexes only
  (`reactions.observedAt|localDate|*mealIds`, `customSymptoms.nameKey`, `alerts.kind|status|[relatedType+relatedId]`).
  Red-flag Alerts (`kind: 'red_flag'`, `source: 'static'`, `dedupKey` `redflag.<rule>:<localDate>`) use the existing
  Alert shape. New golden fixture `src/test/fixtures/export/v1-005.json` = the 004 `v1.json` (kept unchanged) plus a
  grouped pair, a custom symptom, both link states, a vomiting reaction with `vomitCount`, a red-flag Alert and
  `hiddenSymptomCodes`, checked by `src/application/transfer/golden-v1-005.test.ts`.
- **Spec 006 (no Dexie bump, `exportVersion` stays 1):** `DailyHealth` finalised (`src/domain/schemas/daily-health.ts`),
  pre-release, no stored rows before v1, existing index only (`dailyHealth.localDate`; one live row per date is
  enforced by `DexieDailyHealthRepository.upsertByLocalDate`). DM-006-1: `sleepQuality` is an int **1–4** (1 Poor ·
  2 Fair · 3 Good · 4 Very good), replacing `Score10` — spec 009's `sleep.quality` metric must use 1–4. DM-006-2:
  strict schema with refinements — `bristolType` absent when `bmCount === 0`, and at least one measure besides the
  common fields and `localDate` (`notes` alone counts); `ostomyOutput {emptyings 0–30, volumeMl 0–5,000, consistency
  liquid|thick_liquid|paste|formed}` omitted when empty; `weight`/`temperature` `{value, unit}` stored as entered, one
  decimal, 20–300 kg / 34–43 °C equivalents; `fluidMlOverride` int 0–10,000; `notes` ≤ 2,000. DM-006-3: infra `meta`
  key `lastCheckInEvalAt` (Instant; reconcile bookkeeping; never exported). Check-in red-flag Alerts use the existing
  Alert shape (`relatedType: 'daily_health'`; message keys `redflag.fever.temperature`, `redflag.severe_pain.checkin`,
  `redflag.no_bm_gas`, `redflag.no_output_gas`; `redflag.no_bm_gas:<first date of the run>`). New golden fixture
  `src/test/fixtures/export/v1-006.json` = the 005 `v1-005.json` (kept unchanged) plus a bowel row, an ostomy row, a
  row with `fluidMlOverride`, a notes-only row and a check-in red-flag Alert, checked by
  `src/application/transfer/golden-v1-006.test.ts`.
- **Spec 007 (no Dexie bump, `exportVersion` stays 1 — the format is now frozen for the v1 release):** export/import
  built on the existing envelope (`CURRENT_EXPORT_VERSION = 1`, empty importer chain in
  `src/application/transfer/importers/`; format reference [EXPORT_FORMAT.md](EXPORT_FORMAT.md)). Infrastructure only,
  never exported: DM-007-1 `meta.lastExportAt` = last **successful JSON** export (not CSV, not a cancelled share) and
  new `meta.lastImportAt`; DM-007-2 `backups.label` (file name shown in "Undo last restore"); `pre_import` snapshots
  share the ring of 2 with `pre_migration`. No user-entity change. New combined golden file
  `src/test/fixtures/export/v1-full.json` (every v1 table with rows, profile with care team, stage history with a
  regress and a tombstone, a deleted meal, hidden built-in + custom symptoms); all earlier golden files unchanged.
  `src/application/transfer/golden.test.ts` imports every `v*.json`; `round-trip.test.ts` proves export → wipe →
  Replace → export is lossless.
- **Planned next:** Dexie v2 adds `aiNoteCache: 'key, createdAt'` with spec 011 (v3 release), no row transforms.
