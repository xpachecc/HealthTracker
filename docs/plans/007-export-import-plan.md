# Plan — 007 Export (JSON + CSV), JSON import (replace / merge), delete all my data
Spec: docs/specs/007-export-import.md · Branch: feat/007-export-import · Release: v1 · Estimate: 6 sessions · Status: In review
Depends on: plans/specs 001 (Dexie v1, base repository `bulkUpsert`/`all({includeDeleted})`, `UnitOfWork`, `db/snapshot.ts`, `db/recovery.ts`, `db/reset.ts`, envelope builder stub, `FileSink` port, reconcile), 002 (profile, care team, `/welcome`), 003 (`stageAt`, `rebuildTimeline`/history invariants), 004 (foods/meals schemas, `itemFluidMl`, protein/fiber, `FoodSeedService`), 005 (reactions, custom symptoms, `linkState`), 006 (dailyHealth, `effectiveFluidMl`, `mealsCount`); 008/009 schema stubs and CSV column lists for header-only files

## Approach
Everything that decides correctness is pure and lives in `domain/`: the strict `ExportEnvelopeV1Schema`, the upgrade
chain (empty for v1), normalization of derived fields, cross-row validation (problems carry table/id/path/rule, never
values), LWW merge and the merge planner (natural keys, food/custom-symptom remaps, stage-timeline rebuild, alert
dedup). Application services sit on top: `ExportService` (JSON streamed per table into a Blob; CSV via column maps,
RFC 4180 encoder with formula-injection guard, README, lazily imported `fflate`), `ImportService` (inspect with no
writes → commit with optional user backup, mandatory `pre_import` snapshot and one atomic `rw` transaction → reconcile)
including undo of the last restore, and `DataService.deleteAll`. UI is `/more/data` (export, preview sheet, restore
outcome, delete-all sheet) plus the `/welcome` restore entry. The golden v1 fixture assembled by 004–006 is consolidated
and frozen here, with lossless round-trip and offline E2E proofs. Nearly every task touches `src/db` or the export
format and is flagged high-risk.

## Progress
| Phase | Tasks | Done |
|---|---|---|
| A — Envelope, validation & merge domain | 4 | 4 |
| B — Export services (JSON + CSV) | 6 | 6 |
| C — Import, undo & delete-all services | 6 | 6 |
| D — Data screen UI | 4 | 4 |
| E — Golden fixtures, E2E & docs | 3 | 3 |

## Phase A — Envelope, validation & merge domain
Goal: pure, total functions decide validity and merge outcomes · Exit criteria: unit tests T14–T18, T20, T27–T32 green; problem objects proven value-free; `npm run lint` boundary rules clean (no Dexie in `domain/merge`).
- [x] 007-A1 — Export envelope schema, version detection and upgrade chain (high-risk: export format)
  - Files: `src/domain/schemas/export-envelope.ts`, `src/application/transfer/importers/index.ts`, `src/application/transfer/detect.ts`, `src/application/transfer/upgrade.ts` (+ tests)
  - Do: `ExportEnvelopeV1Schema` strict (`format`, `exportVersion: 1`, `appVersion`, `dbVersion`, `exportedAt`, `exportedTz`, `includesDeleted: true`, `tables` with exactly the 11 user tables, rows using the current strict entity schemas); `CURRENT_EXPORT_VERSION = 1`; `detect(text, size)` → invalid (not JSON, wrong `format`, non-integer/< 1 version, > 50 MB) | newer-version | ok; `upgrade(env)` = ordered importer steps (empty list in v1).
  - Tests: unit T14 (invalid variants, > 50 MB), T15 (newer version refused), chain runs on `v1-minimal.json` and `v1.json` (T16 unit part).
  - Satisfies: AC2, AC15, AC16, AC17
  - Note: `ExportEnvelopeV1Schema` already existed from 001 and matched the Do list; A1 adds `CURRENT_EXPORT_VERSION` (= `EXPORT_VERSION`) and the `ExportEnvelope` alias. `detect` returns `{kind: 'invalid' | 'newer' | 'ok'}`; "50 MB" is taken as 50 × 1024 × 1024 bytes and checked before parsing. `upgrade(env, steps = IMPORTER_STEPS)` takes the step list as a parameter so the chain order is unit-tested with synthetic steps.
- [x] 007-A2 — Normalization and cross-row validation
  - Files: `src/domain/merge/normalize.ts`, `src/domain/merge/validate.ts` (+ tests)
  - Do: `normalize(env)` recomputes `localDate` (instant + tz) for meals/reactions/exerciseSessions and `Meal.foodIds`; `crossValidate(env, local?, mode)` → errors: Zod failure (incl. unknown field), duplicate id per table, > 1 live `DailyHealth` per `localDate`, > 1 open `DietStageEntry`, `MealItem.foodId` missing in file `foods` (replace) or file ∪ local (merge), singleton with wrong id; warnings: dangling reaction `mealIds` / alert `relatedId`; `ImportProblem {table, rowId?, path, rule}` with no values; cap at 100 listed (count total).
  - Tests: unit T17 (each error type; serialized problems contain no field values; max 100), T18 (dangling refs → warnings), T20 (wrong `localDate`, stale `foodIds` recomputed).
  - Satisfies: AC18, AC19, AC21
  - Note: Mechanical choices — envelope-level problems (header fields, missing/unknown/non-array tables) use `table: 'envelope'`; `rule` is the Zod issue code, a schema's stable custom issue code (e.g. `dietStage.endedAt.notAfterStart`), or an `IMPORT_RULES` code; one problem per unknown key (`unrecognized_keys`); a row id is listed only when it is a UUID or the singleton id (never arbitrary text); the singleton id literal is reported once as `singleton_id`; every open live stage entry is listed when there are > 1. Errors and warnings are each capped at 100 with `errorCount`/`warningCount` totals. `crossValidate` also returns the parsed envelope (Zod defaults applied) when there are no errors, for the planner. Warnings resolve references against file rows (replace) or file ∪ local (merge), tombstones included; `day` alerts are never dangling. Normalize leaves rows it cannot derive from (bad instant/zone, malformed items) for validation to report.
- [x] 007-A3 — LWW and base merge planner
  - Files: `src/domain/merge/lww.ts`, `src/domain/merge/plan.ts` (`planReplace`, `planMerge` core) (+ tests)
  - Do: `lww(local, incoming)` (incoming wins only if `updatedAt` later; tie → local); `planReplace(env)`; `planMerge(env, local)` per table by `id` (absent → insert; present → LWW whole row; tombstones participate), singletons by fixed id, `DailyHealth` natural key `localDate` (winner's fields under the **local** id; tie → local); counts per table and `isNoop` for "Nothing new to add."
  - Tests: unit T27 (LWW incl. tombstones and ties), T28 (local id kept), idempotency (planMerge of an already-merged state → noop, T33 unit part).
  - Satisfies: AC28, AC29, AC34
  - Note: `ImportPlan = {mode, writes (rows to put per table), counts {inserted, updated} per table, stageAdjustments, isNoop}`; replace writes every file row and is never a no-op. `incomingWins(local, incoming)` is exported beside `lww` so the planner decides by timestamp, not object identity. DailyHealth natural key applies only to a **live** incoming row whose `localDate` matches a **live** local row with another id; incoming tombstones and rows matching only a local tombstone merge by id (no conflict with "one live row per date"). `overlay`/`applyPlan` (pure) give the post-merge view for A4 and the idempotency tests.
- [x] 007-A4 — Merge remaps, stage-timeline rebuild, alert dedup
  - Files: `src/domain/merge/remap-foods.ts`, `src/domain/merge/remap-custom-symptoms.ts`, `src/domain/merge/alert-dedup.ts`, `src/domain/diet/history-invariants.ts` (reuse/extend `rebuildTimeline`) (+ tests)
  - Do: Food natural key (`nameKey`, `brandKey`) with no id match → don't insert; rewrite incoming `MealItem.foodId` and goal `rule.params.foodId`, recompute `foodIds`; tolerance + `toleranceUpdatedAt` from incoming only if later; `isFavorite` = local OR incoming. CustomSymptom (`nameKey`, `group`) → rewrite `custom:<id>` in reactions and `settings.hiddenSymptomCodes`. Stage timeline rebuild when invariants break (sort live by `startedAt`, drop duplicate (`stageCode`, `startedAt`) keeping later `updatedAt`, chain `endedAt`, last open, re-derive `direction`) with "N entries adjusted" count. Live alerts sharing `dedupKey` → keep earliest `createdAt`, soft-delete others. Rows changed by remap/rebuild get `updatedAt = now` (Clock injected).
  - Tests: unit T29, T30, T31 (overlap, two open, duplicates), T32.
  - Satisfies: AC30, AC31, AC32, AC33
  - Note: Wired into `planMerge(env, local, now)` (A3's signature gains `now`, the injected Clock's instant; domain never reads the clock). Order: natural-key matches are computed on the file, matched foods/custom symptoms are dropped from the incoming rows, LWW runs, then remaps rewrite only the rows being written (so a re-import stays a no-op), matched local foods get tolerance/favorite merged onto their post-LWW version, then the stage rebuild and alert dedup run over local ∪ writes; counts are recomputed from the final writes (id known locally → updated). Mechanical choices: an incoming food with no `toleranceUpdatedAt` never overrides; hidden symptom codes duplicated by the rewrite are de-duplicated (first kept); alert dedup breaks a `createdAt` tie by lower id; the stage rebuild runs whenever `checkHistoryInvariants` reports a violation. `rebuildTimeline(entries, now)` reuses 003's `repairHistory` on full rows: for exact (`stageCode`, `startedAt`) duplicates it is exactly AC32 (later `updatedAt` kept); two live entries sharing `startedAt` with *different* stage codes (not covered by AC32) are resolved the same way as 003 AC29, since chaining them would write an invalid `endedAt = startedAt` row. Goal `rule.params.foodId` remap is read structurally (Goal is a v1 stub) and tested on a synthetic goal row.
- Note (phase exit, 2026-11-03): Exit criteria verified — T14–T18, T20, T27–T32 unit tests green (`npx vitest run src/domain/merge src/domain/diet src/application/transfer`); problem objects proven value-free (`validate.test.ts` "serialized problems contain no field values"); `npm run lint` (incl. boundary rules) clean, no Dexie import under `src/domain/merge`; `npm run lint:copy`, `npm run typecheck` clean; full suite 215 files / 1,747 tests pass. No spec AC is ticked yet: each Phase A AC (AC2, AC15–AC21, AC28–AC34) also needs the service, commit or preview parts in Phases B–D.

## Phase B — Export services (JSON + CSV)
Goal: complete JSON backup and readable CSV zip, both offline and within budget · Exit criteria: service/unit tests T2–T12 green; JSON export < 3 s ×3 CI on the two-year dataset; bundle check proves `fflate` not in the initial chunk (T39).
- [x] 007-B1 — File ports and browser adapters
  - Files: `src/application/ports/{file-sink,file-picker,label-resolver}.ts`, `src/infra/file-sink.ts`, `src/infra/file-picker.ts`, `src/app/services.ts`, `src/app/label-resolver.ts` (+ tests)
  - Do: `FileSink.save({name, mime, blob})` → `'shared' | 'downloaded' | 'cancelled'` (Web Share with files when `navigator.canShare({files})`, else anchor download + `URL.revokeObjectURL`; `AbortError` → cancelled; other errors reject); `FilePicker.pick(accept)`; `LabelResolver` resolving codes via feature `strings.ts` (wired in `app/`, so `application/` never imports `features/`).
  - Tests: unit — share vs download branch, AbortError → cancelled, failure rejects (mocked `navigator`).
  - Satisfies: AC1, AC4, AC6
  - Note: The 001 `FileSink` port took a `File`; it now takes `{name, mime, blob}` as the Do says, so `RecoveryScreen` (and its test) and `bootstrap.tsx` were updated, and the 001 download-only stub became `createFileSink` (share → download fallback). `LabelResolver.label(vocabulary, code)` returns `undefined` for unknown codes (e.g. `custom:<id>`, labelled from the CustomSymptom name by the CSV maps) and covers 14 vocabularies; alert kinds had no singular label, so `alertStrings.kind` (`Stage note` / `Care prompt`) was added. `AppServices` gains `fileSink`, `filePicker`, `labels`, overridable through `createAppServices({ports})` for tests. The FilePicker resolves `undefined` on the input's `cancel` event (browsers without it leave the promise pending until a later pick).
- [x] 007-B2 — ExportService.exportJson and buildEnvelope (high-risk: export format)
  - Files: `src/application/transfer/export-service.ts`, `src/application/transfer/envelope-builder.ts` (extend 001 stub) (+ tests, + perf)
  - Do: Read tx over all user tables (`all({includeDeleted: true})`), header + per-table `JSON.stringify` Blob parts (2-space indent, UTF-8), file `healthtracker-backup-<local YYYY-MM-DD>.json`; set `meta.lastExportAt` only when the sink returns shared/downloaded; cancelled → unchanged, no error; failure → typed error for "Couldn't create the file…". Never includes `changes`, `meta`, `drafts`, `secrets`, `backups`, caches.
  - Tests: export T2 (shape, all tables, tombstones), T3 (seeded secret: file never contains the key, its last 4 chars, or `anthropic_api_key`; no infra tables), T4 (lastExportAt success/cancel), T5 perf < 3 s ×3, T6 service part.
  - Satisfies: AC1, AC2, AC3, AC4, AC5, AC6
  - Note: The "read tx" is `uow.run(USER_TABLE_NAMES, …)` (the existing UnitOfWork is read-write; reads only, so one consistent snapshot without a new API). `envelopeJsonParts` builds one Blob part per table whose concatenation equals `JSON.stringify(envelope, null, 2)` (tested). Needed beyond the listed files: `meta.lastExportAt` typed in `repositories/types.ts` (`TransferMetaValues`) + `LAST_EXPORT_AT` in `ports/meta-keys.ts`; `DexieSingletonRepository.all()` (profile/settings had no `all`); read-only `DexieRepository` instances for the stub `exerciseSessions`/`goals` tables in `app/services.ts`; `services.export` wired; `createTestServices({ports})`. Any failure building the file or in the sink → `ExportFailedError` (cause kept), `lastExportAt` untouched. T5 runs on the two-year dataset as generated today (600 foods, 5,000 meals / 10,000 items; no generators exist yet for the other tables): ~0.6 s locally vs the 3 s budget.
- [x] 007-B3 — CSV encoder
  - Files: `src/application/transfer/csv/encode.ts`, `src/application/transfer/csv/columns.ts` (column helpers: `_label`, `_utc`/`_local`, `;`-joined arrays, booleans) (+ tests)
  - Do: RFC 4180 (comma, CRLF, quote when comma/quote/CR/LF, double quotes), UTF-8 BOM prepended per file; text cells starting with `=`, `+`, `-`, `@`, TAB or CR prefixed with `'` (numeric columns never); instants as `<name>_utc` ISO + `<name>_local` `YYYY-MM-DD HH:mm` in the row's `tz`, plus `tz`; code columns get sibling `_label`; live rows only.
  - Tests: unit T8 (quoting, CRLF, BOM, newlines in notes, deleted excluded), T9 (labels; `_local` across DST), T10 (formula guard on text only, e.g. note "-5 pain").
  - Satisfies: AC8, AC9, AC10
  - Note: Cells are typed (`string | number | boolean | undefined`): the formula guard applies to every string cell and never to numbers, so numeric columns must pass JS numbers. Every line, the header included, ends in CRLF (so a header-only file is `BOM + header + CRLF`). `encodeCsv` drops rows carrying `deletedAt`; rows without that field (care-team members, settings key/value rows) are kept. `_local` uses `date-fns` `format` on a `TZDate` (`yyyy-MM-dd HH:mm`, 24 h); unknown codes get an empty `_label`.
- [x] 007-B4 — CSV column maps: profile, care team, settings, stages, foods, custom symptoms, alerts, v2 headers
  - Files: `src/application/transfer/csv/{profile,care-team,settings,diet-stages,foods,custom-symptoms,alerts,exercise-sessions,goals}.ts` (+ tests)
  - Do: Columns per §Data "CSV files": settings as key/value rows (never secrets), diet stages with `duration_days`, foods with `times_eaten` (derived) and `is_builtin`, alerts columns; `exercise_sessions.csv` and `goals.csv` header-only in v1 using the column lists in specs 008/009.
  - Tests: unit — headers exact per file even with empty tables; derived `duration_days`, `times_eaten`; settings rows contain no AI key fields.
  - Satisfies: AC7, AC9
  - Note: Each map is a `CsvFileDef {file, columns, rows(source)}` (`columns.ts`, with `CsvSource = {tables, now, tz}`); `encodeCsvFile` encodes one. Mechanical choices: `care_team.csv` has `id,name,role,phone` (members are embedded and have no timestamps; `role` as stored, no label column since the spec lists none); `settings.csv` rows are exactly the spec's list — `units.weight|temperature|fluid|distance`, `reaction_window_minutes`, `modules.<id>` per override, `hidden_symptom_codes` (`;`-joined) — no `ai.*`, theme or day-counter rows; `diet_stages.csv` adds `tz` after the instants (AC9 "plus `tz`"), sorted by `startedAt`, `duration_days` = spec 003 `periodDays` in the device zone at export; files whose instants are listed only as `_utc` (`tolerance_updated_at_utc`, `read_at_utc`) get only `_utc`. `times_eaten` = spec 004 B10 exposure count via a new pure `exposureCounts(meals)` in `domain/correlation/exposures.ts` (tested equal to `foodEvidence().n`). Header-only v2 files use the 008/009 column lists verbatim; **discrepancy:** spec 007 says `goals.csv` has a `rule_json` column, spec 009's list has `params_json` and no `rule_json` — the 009 list is used per this task's Do (re-verify when 009 lands).
- [x] 007-B5 — CSV column maps with derived values: meal items, reactions, daily health
  - Files: `src/application/transfer/csv/{meal-items,reactions,daily-health}.ts` (+ tests)
  - Do: `meal_items.csv` one row per item with meal columns repeated and derived `fluid_ml`, `protein_g_eaten`, `fiber_g_eaten`, `stage_at_meal` + label via spec 004/003 domain functions; `reactions.csv` with `link_status` (`linked|not_food_related`), `meal_ids` `;`-joined, labels; `daily_health.csv` per spec 006 list incl. derived `fluid_ml_auto`, `fluid_ml_effective`, `meals_count`, `weight_kg`, `temperature_c`.
  - Tests: unit T11 (derived columns equal the domain functions on a fixture), reactions link status, daily-health derived columns (T34 of spec 006, CSV part).
  - Satisfies: AC11
  - Note: `protein_g_eaten`/`fiber_g_eaten` use a new pure `itemNutrientG(item, food, nutrient)` extracted from spec 004's `nutrientG` (which now sums it, unchanged behaviour), so per-item values sum exactly to the daily totals (tested). `fluid_ml` = `itemFluidMl(item).ml` (0 for a "not counted" item). Values are written unrounded so they equal the domain functions. `meal_items.csv` uses `meal_id`/`item_id` plus the meal's `created_at_utc`/`updated_at_utc` (no separate `id`); rows sorted by `eatenAt`. A custom symptom's `symptom_code_label` is its CustomSymptom name (tombstoned symptoms included). `daily_health.csv` columns follow spec 006's list ("each field" + derived); no `tz` column (no instants in the row); rows sorted by date; meals grouped by `localDate` once so the per-date aggregates stay linear.
- [x] 007-B6 — README builder and exportCsv zip
  - Files: `src/application/transfer/csv/readme.ts`, `src/application/transfer/export-service.ts` (`exportCsv`) (+ tests, + `scripts/check-bundle-chunks.test.ts`)
  - Do: README with export date/time, app version, patient summary (procedure, surgery/discharge dates, ostomy, current diet stage), care-team names/roles/phones, file list with one-liners, derived-column explanations, the fixed disclaimer; `exportCsv` lazily `import('fflate')`, `zipSync({...}, {level: 6})`, `healthtracker-export-<date>.zip`, `application/zip`; never touches `meta.lastExportAt`.
  - Tests: unit T12; export T7 (unzip round trip, file list, headers on empty tables); T4 CSV part (lastExportAt unchanged, AC13); T39 bundle check.
  - Satisfies: AC7, AC12, AC13
  - Note: Dependency `fflate` 0.8.3 added (exact pin; to be noted in the PR, E3). `exportCsv` loads it with `import('fflate')` in parallel with building the files; zip order = README then the 12 CSVs (`CSV_FILES`); any failure → `ExportFailedError`; `lastExportAt` is never touched (tested for shared/downloaded/cancelled). README text lives in `csv/readme.ts` (application layer, so not scanned by `lint:copy`): plain UTF-8, CRLF, no BOM; absent details read "Not set", an empty care team "None listed"; care-team roles are labelled through a new `careTeamRole` LabelResolver vocabulary (free-text roles printed as entered); the current diet stage is `stageAt(history, exportedAt)`. The bundle check found that B3's `date-fns` `format` pulled a docs URL into the main bundle (failing `check-bundle-urls`), so `localDateTime` now uses `Intl.DateTimeFormat` (`h23`) — same output, DST tests unchanged. T39 (`scripts/check-bundle-chunks.test.ts`) walks index.html entries and their static imports (never `import(…)`) and proves no initial chunk contains fflate's zip code.
- Note (phase exit, 2026-11-09): Exit criteria verified — T2–T5, T6 (service part), T7–T12 green (`npx vitest run src/application/transfer src/test/perf/export-json.test.ts`); JSON export on the two-year dataset ~0.6 s vs the 3 s budget; after `npm run build`, `REQUIRE_DIST=1 npx vitest run scripts/` passes incl. T39 (fflate only in a lazily imported chunk). Also clean: `npm run lint`, `lint:copy`, `typecheck`; full unit suite 226 files / 1,842 tests; Chromium E2E (mobile-390, mobile-360) 150/150. Spec ACs ticked: AC2, AC3, AC5, AC8–AC13. AC1, AC4, AC6, AC7 also need the `/more/data` UI (D1).

## Phase C — Import, undo & delete-all services
Goal: restore is previewed, atomic, recoverable and undoable; delete-all is complete · Exit criteria: service tests T13, T19 (model), T21–T26, T33, T34, T37 green; import validate + replace < 5 s and Combine < 8 s (×3 CI) on the two-year dataset; injected mid-tx failure leaves the DB deep-equal to before.
- [x] 007-C1 — Pre-import snapshots and infra meta keys (high-risk: `src/db`)
  - Files: `src/db/snapshot.ts`, `src/application/ports/meta-keys.ts` (`lastImportAt`), `src/repositories/dexie/backups-repository.ts` (+ tests)
  - Do: `snapshot.write('pre_import', {label})` writing `{id, createdAt, reason, fromDbVersion, label, payload: ExportEnvelope}` (DM-007-2 `label`, never exported); ring of 2 across reasons (oldest evicted); quota failure → typed `SnapshotSpaceError`; `meta.lastImportAt` (DM-007-1).
  - Tests: integration T22 (snapshot written, ring of 2 incl. `pre_migration` eviction), quota error path.
  - Satisfies: AC23, AC37
  - Note: `db/snapshot.ts` already wrote `{id, createdAt, reason, fromDbVersion, label, payload}` with a ring of 2 across reasons (001); its core is now shared by `writeSnapshot` (version-less raw open, pre-migration) and a new `writeSnapshotOpen(db, …)` used on the open database before an import. `DexieBackupsRepository.write(reason, {label, appVersion})` / `latest(reason)` behind a `BackupsRepository` interface; `SnapshotSpaceError`, `BackupRecord` and the `lastImportAt` meta key live in `repositories/types.ts` (application imports them from there / `ports/meta-keys.ts` `LAST_IMPORT_AT`), because `db/` may not import application code. Quota errors (`QuotaExceededError`, also nested) map to `SnapshotSpaceError`; others pass through.
- [x] 007-C2 — ImportService.inspect (no writes)
  - Files: `src/application/transfer/import-service.ts` (`inspect`), `src/application/transfer/preview-model.ts` (+ tests)
  - Do: Steps 1–6 of B3: read ≤ 50 MB → parse → detect → upgrade → normalize → validate (errors stop; warnings kept) → `planReplace`/`planMerge` against local data; preview model: file name, exported date, format version, live counts (meals, symptoms, check-ins, stage entries, foods, notes & prompts, exercise, goals), entry date range, warnings, stage adjustments count, `hasUserRows` (hide checkbox/mode on empty DB), `hasDrafts`, `isNoop`. Spy proves zero repository writes.
  - Tests: service T13 (no writes before confirm), T19 model part (counts, range), T33 (second Combine → noop), rejection variants from A1/A2 surfaced.
  - Satisfies: AC14, AC15, AC16, AC18, AC19, AC20, AC21, AC34
  - Note: `inspect(file, mode)` → `{kind: 'preview', model, envelope, plan}` or `{kind: 'rejected', reason: 'invalid' | 'newer' (exportVersion) | 'problems' (problems ≤ 100, problemCount)}`; the size is checked before the file is read. Local rows come from `ExportService.buildEnvelope()` (one transaction, read only). Mechanical choices: `hasUserRows` ignores the `settings` row (created on first open) and seed foods (created by the app), so a fresh install counts as empty; `dateRange` spans the live meals', symptoms' and check-ins' `localDate`s; the model also carries `fileHasProfile` (routing, spec 002 AC2). `DraftRepository.count()` added for `hasDrafts`. T13 proves no write (no Dexie write call, every table — user, `changes`, `meta`, `drafts`, `backups`, `secrets` — deep-equal before/after); T33 here is the "file already on the device" case (the commit-then-Combine case lands with C4).
- [x] 007-C3 — ImportService.commit — Replace (high-risk: `src/db`, atomic restore)
  - Files: `src/application/transfer/import-service.ts` (`commit`), `src/repositories/dexie/base-repository.ts` (`bulkUpsert` preserve timestamps, `clearAll` via UnitOfWork) (+ tests, + perf)
  - Do: If `userBackupFirst` → run `exportJson` through FileSink; cancelled/failed → abort "Restore cancelled. Nothing was changed."; always write the `pre_import` snapshot before the tx (space error → abort message); single `rw` tx: clear user tables, write rows with original `createdAt`/`updatedAt`/`deletedAt`, clear `changes` and append one `put` change row per imported entity, clear `drafts`; leave `meta.deviceId` and `secrets` untouched; any failure → whole tx aborts.
  - Tests: service T21, T23 (timestamps preserved, changes rebuilt, drafts cleared, deviceId/secrets untouched), T24 (injected failure → deep-equal pre-state), T26 (export → wipe → replace → export deep-equal), perf < 5 s ×3.
  - Satisfies: AC22, AC23, AC24, AC25, AC27
  - Note: `bulkUpsert(rows, {preserveTimestamps: true})` already existed in the base repository (validates every row, writes them as given, one `put` change row each); singletons gained the same method (fixed-id check). `clearAll(tables)` is on a new `ClearingUnitOfWork` extending `UnitOfWork` (implemented by `DexieUnitOfWork`), so existing UnitOfWork stubs stay valid. `commit` returns an `ImportOutcome` (`restored` with counts | `cancelled` | `no_space` | `failed`) for the D3 copy. The user backup runs only when the checkbox is on **and** the device has user rows (the checkbox is hidden otherwise); a cancelled or failed backup → `cancelled`. The snapshot is always written, before the transaction (label = file name). Inside one `rw` transaction over the 11 user tables + `changes` + `drafts`: clear all, then write in `IMPORT_WRITE_ORDER` (foods before meals, custom symptoms before reactions, alerts last). Post-commit steps (`lastImportAt`, event, reconcile, route) are C4. Perf: inspect + commit of the two-year dataset ~2.2 s locally vs 5 s.
- [x] 007-C4 — ImportService.commit — Combine, post-commit reconcile (high-risk: `src/db`)
  - Files: `src/application/transfer/import-service.ts`, `src/application/foods/food-usage-reconcile.ts`, `src/app/modules.ts` (register `import.completed` jobs) (+ tests)
  - Do: Combine writes the merge plan in one tx (inserts, LWW winners with winner timestamps, remapped/rebuilt rows with `updatedAt = now`, dedup soft-deletes); after commit (both modes): `meta.lastImportAt`, emit `import.completed {mode}`; reconcile: `FoodSeedService.ensureSeeds` (004), recompute `useCount`/`lastUsedAt` from live meals, goals re-evaluate (handler of 009 when enabled), red flags only within their recency window; outcome carries counts and target route (`/today`, or `/welcome` if no profile). Import never changes `Food.tolerance` except via the AC30 merge rule.
  - Tests: service T25 (event, reconcile, routing / no-profile → `/welcome`), Combine end-to-end on fixtures, food usage recompute, tolerance untouched on Replace (spec 004 T29 import part), perf Combine < 8 s ×3.
  - Satisfies: AC26, AC28, AC35
  - Note: User decision 2026-11-09 (spec 007 Q-007-6, spec 002 OQ-002-8): a restore whose file has no profile lands on `/setup/surgery` (spec 002 AC2), not `/welcome`; T25 asserts `/setup/surgery`. Applies to D3's routing too.
  - Note: Combine writes `plan.writes` with `bulkUpsert(…, {preserveTimestamps: true})` in one `rw` transaction over the user tables (nothing cleared), in the same `IMPORT_WRITE_ORDER`. After commit (both modes): `meta.lastImportAt` = now; route = ProfileService `ensureOnboardingCompletedAfterImport()` (spec 002 AC2, 002 impact report: sets `onboardingCompletedAt` on an imported profile lacking it → `/today`; no profile → `/setup/surgery`; on a failure there it falls back to what the file held); then `import.completed {mode}`, whose existing subscription runs the reconcile jobs (already registered: diet repair, seeds). Jobs are registered in `app/services.ts`, not `app/modules.ts` (module definitions have no access to services; 003/004 register their `import.completed` jobs there too). New job `meals.recomputeFoodUsage` (`application/foods/food-usage-reconcile.ts`): `useCount` = live meals containing the food (as MealService counts it), `lastUsedAt` = newest such meal's `createdAt` (its save time; absent when unused); only differing foods are written, through `put` (tolerance untouched). "Red flags only within their recency window": the 006 check-in red-flag job now also runs on `import.completed` (it already evaluates only today − 2 … today, with dedup keys). Goals re-evaluation: no handler in v1 (plan risk note). Because of the AC2 step, a Replace of a file whose profile lacks `onboardingCompletedAt` writes one profile row after the import (T23 asserts it; T26 uses a phone's own export, which has it). Perf: Combine of the two-year file into a device holding its most recent month ~2.1 s locally vs 8 s; a scenario that overwrites thousands of existing indexed rows is not used because fake-indexeddb is quadratic on overwrites (~117 s for 5,000 meals, while inserts take ~1 s), which a real browser is not.
- [x] 007-C5 — undoLastRestore (high-risk: `src/db`)
  - Files: `src/application/transfer/import-service.ts` (`undoLastRestore`, `latestPreImportBackup`) (+ tests)
  - Do: Load the newest `pre_import` backup payload into memory → snapshot current data as a new `pre_import` backup → restore payload with Replace semantics (upgrade chain + validation, atomic); expose whether a `pre_import` backup exists (hidden when evicted by `pre_migration`).
  - Tests: service T34 (undo restores previous state; undo of undo works; hidden after eviction).
  - Satisfies: AC36, AC37
  - Note: `latestPreImportBackup()` → `{id, createdAt, label?}` of the newest kept `pre_import` backup (undefined once evicted). `undoLastRestore()` returns an `ImportOutcome`: the payload goes through `detectParsed` (new, `detect` without the text step) → upgrade → normalize → `crossValidate(…, 'replace')`; an unreadable or missing backup → `failed` with nothing written. The new safety copy keeps the undone backup's label (it holds the data that file brought in). Then the same atomic Replace transaction and after-commit steps as `commit` (`lastImportAt`, landing route, `import.completed {mode: 'replace'}`). `AppServices.repos.backups` exposed (tests write `pre_migration` backups through it).
- [x] 007-C6 — DataService.deleteAll (high-risk: `src/db`)
  - Files: `src/application/data/data-service.ts`, `src/db/reset.ts` (keep Workbox precache), `src/db/database.ts` (`versionchange` close) (+ tests)
  - Do: `db.close()` → `Dexie.delete(name)` (all tables incl. `secrets`, `backups`, `drafts`, `meta`) → clear `localStorage`/`sessionStorage` → delete Cache Storage keys that are not Workbox precache caches → `location.replace('/welcome')`; blocked delete → other tabs close on `versionchange`; still blocked after 3 s → typed error "Close other HealthTracker tabs and try again. Nothing was deleted."; next open creates a new `meta.deviceId`.
  - Tests: service T37 (blocked after 3 s with fake timers), unit for cache filter (precache kept), integration: reopen after delete has no rows and a new `deviceId`.
  - Satisfies: AC39, AC40, AC41
  - Note: 001's `db/reset.ts` already closed/deleted the database, cleared local/session storage and kept the Workbox precache (Q-007-3); C6 adds the 3 s blocked guard: the delete races a timer and returns `'deleted' | 'blocked'`; when blocked nothing else is cleared. `DataService.deleteAll()` (application) gets `reset` and `replaceLocation` injected by `app/services.ts` (application may not import `db/`), throws `DeleteBlockedError` when blocked, else `location.replace('/welcome')`. `db/database.ts` needed no change: other tabs already close their connection on `versionchange` through 001's `db/version-change.ts` (wired at bootstrap; they show the 001 "newer version" notice — 001 impact report). Limitation: IndexedDB can't cancel a blocked delete request, so if the other tab closes after the 3 s message, that pending delete still completes (the database only; storage and caches stay). T37 timing uses fake timers on a never-settling delete; a real held-open connection is also proven to block.
- Note (phase exit, 2026-11-09): Exit criteria verified — service tests T13, T19 (model), T21–T26, T33, T34, T37 green (`npx vitest run src/application/transfer src/application/data src/db/reset.test.ts src/repositories/dexie/backups-repository.test.ts`); restore (inspect + Replace) of the two-year dataset ~2.2 s vs 5 s and Combine ~2.1 s vs 8 s (`src/test/perf/import-*.test.ts`); injected mid-transaction failures (Replace and Combine) leave the data deep-equal to before. Also clean: `npm run lint`, `lint:copy`, `typecheck`, `npm run build` + `REQUIRE_DIST=1` script checks; full unit suite 235 files / 1,889 tests; Chromium E2E (mobile-390, mobile-360) 150/150. Spec ACs ticked: AC21, AC23, AC27–AC31, AC33, AC35, AC41. Not yet: AC14–AC20, AC22, AC24–AC26, AC32, AC34, AC36, AC37, AC39, AC40 need the preview/outcome/data-screen UI or copy (Phase D) or E2E (Phase E); AC17 needs E1's every-golden-file test.

## Phase D — Data screen UI
Goal: `/more/data` and `/welcome` restore entry expose export, restore, undo and delete-all with the spec's copy · Exit criteria: RTL tests T6, T19, T34, T35 (UI parts) pass by role/label; axe clean on `/more/data` and its sheets; no file contents or names in URLs.
- [x] 007-D1 — `/more/data` screen: export, last backup, undo row
  - Files: `src/features/data-transfer/components/DataScreen.tsx`, `src/features/data-transfer/index.ts` (`moreRows`, route), `src/features/data-transfer/strings.ts` (+ tests)
  - Do: Intro copy; "Export backup (JSON)" / "Export spreadsheet (CSV)" with inline "Preparing your file…", success snackbar "Backup ready.", failure "Couldn't create the file. Your data is unchanged. Try again?"; "Last backup: <relative date>" from `meta.lastExportAt` (also on More); `meta` warning "Exported files contain your health information in readable form. Share them only with people you trust."; "Undo last restore (<date>)" row with confirm, hidden when no `pre_import` backup.
  - Tests: RTL T6 UI part, last-backup line after export and unchanged after cancel/CSV, T34 UI part.
  - Satisfies: AC1, AC4, AC6, AC7, AC13, AC36, AC37
  - Note: Split to keep components small: `components/ExportSection.tsx`, `components/UndoRestoreRow.tsx`, `components/MoreDataRow.tsx` and `hooks/useLastBackup.ts` beside `DataScreen.tsx`; the route and More row (order 80, `core` module) are registered in `app/modules.ts`, like other features. Contributing `/more/data` makes 002's Welcome "Restore from a backup" button appear (its test and the More row-list test were updated; D3 replaces that entry). Mechanical copy choices (not in spec/UX): "Last backup" is hidden until the first successful JSON export and reads "today" / "yesterday" / "N days ago" (calendar days, device zone); "Backup ready." follows a JSON backup only (the CSV export is not a backup); the undo confirm sheet reads "Undo last restore?" / "Your data goes back to how it was before that restore. What is here now is saved first, so you can undo this too." / [Undo restore], with "Restore undone." after success and the spec's restore failure / no-space copy otherwise; the row date is "Oct 26, 2026" (en-US, device zone). jsdom's `File` has no `.text()`, so the RTL test adds it to its test file.
- [x] 007-D2 — Restore picker and preview sheet
  - Files: `src/features/data-transfer/components/{RestorePreviewSheet,ProblemList}.tsx`, `src/features/data-transfer/hooks/useImportPreview.ts` (+ tests)
  - Do: "Restore from a backup file" → FilePicker → `inspect`; invalid / newer-version messages; problems: "This backup has N problems and can't be restored. Nothing was changed." + "Show details" (≤ 100 rows `table · row id · field path · rule`), no Restore; valid: file name, "Exported <date> · format v<N>", counts, date range, warnings (dangling refs, "Stage history will be combined; N entries adjusted.", "Unsaved drafts will be discarded."), mode Replace (default) / "Combine with what's here (newer version of each entry wins)", checkbox "Save a backup of current data first" (default on; hidden on empty DB); "Nothing new to add." disables Restore.
  - Tests: RTL T19 (counts, range, default mode, checkbox visibility), problem list rendering, noop disables Restore.
  - Satisfies: AC14, AC15, AC16, AC18, AC19, AC20, AC34
  - Note: The preview is a `Sheet` on `/more/data` (no route, nothing in the URL). Picking uses the `FilePicker` port with `application/json,.json`; a dismissed picker opens nothing; switching mode re-inspects the same file (the plan differs per mode), and the backup checkbox state lives in the sheet so it survives that. Mode choice and checkbox are hidden when the device has no user rows (C2 `hasUserRows`), and Restore then passes `userBackupFirst: false`. Shown warnings: dangling links (count), "Stage history will be combined; N entries adjusted." (Combine only), "Unsaved drafts will be discarded." (Replace only, since Combine keeps drafts). Mechanical copy choices: UX's legend "How should we restore?" fails `lint:copy` (banned word "should"), so it reads "How do you want to restore?"; dangling-link warning "N links point to entries that aren't in this backup. They are kept as they are."; "Reading the file…" while inspecting; problem rows `table · row id · path · rule` with "–" for an absent id/path, plus "Showing 100 of N." when capped; all eight AC20 counts are listed (zeros included); dates "Oct 24, 2026" (export date in the device zone, entry range as written). Until D3, Restore closes the sheet and runs `commit` without outcome UI.
- [x] 007-D3 — Restore outcome and `/welcome` restore entry
  - Files: `src/features/data-transfer/components/{RestoreRunner,WelcomeRestoreLink}.tsx`, `src/features/data-transfer/index.ts` (export `WelcomeRestoreLink` for spec 002's `/welcome`) (+ tests)
  - Do: Progress state during commit; messages "Restore cancelled. Nothing was changed.", "Couldn't restore. Your data is unchanged.", space-error copy; success "Restored. 212 meals, 48 symptoms…" and navigate to outcome route; `/welcome` entry offers Replace only, no snapshot/backup checkbox on an empty DB.
  - Tests: RTL — each outcome message, routing to `/today` vs `/welcome`, welcome flow hides mode/checkbox.
  - Satisfies: AC22, AC25, AC26
  - Note: `RestoreRunner.tsx` holds `useRestoreRunner` (commit → outcome), `RestoreStatus` ("Restoring…" / outcome snackbar) and `RestoredSnackbar` (a `today-cards` contribution of `core`, like 005's "Symptom saved."). Success navigates (replace) to the outcome route — `/today`, or `/setup/surgery` for a file without a profile (decision 2026-11-09). The "Restored. …" counts travel in a small in-memory store (`restored-flash.ts`), not router state: while the restored profile settles, 002's first-run guard can redirect once, which drops router state (seen in the RTL test). `WelcomeRestoreLink` (exported from the feature index) replaces 002's Welcome button that navigated to `/more/data` (the guard keeps a profile-less user on `/welcome`, so that route was unreachable there); it opens the same preview with `replaceOnly` (no mode, no checkbox, `userBackupFirst: false`). Mechanical copy choices: "Restoring…"; success "Restored. N meals, N symptoms, N check-ins." (the spec example's first items). Landing on `/setup/surgery` shows no "Restored" message (setup screens have no card slot); the flash then shows on Today once onboarding completes. `onboardingStrings.welcome.restore` is no longer used (left in place).
- [x] 007-D4 — Delete-all sheet
  - Files: `src/features/data-transfer/components/DeleteAllSheet.tsx` (+ test)
  - Do: Sheet copy of AC38 (mentions AI key), [Export backup first] (runs JSON export), "Type DELETE to confirm" field, [Delete permanently] `--danger` enabled only when trimmed input equals `DELETE` case-insensitively; blocked-tab message.
  - Tests: RTL T35 (`delete`, ` DELETE ` enable; `DELET` disabled), blocked message.
  - Satisfies: AC38, AC40
  - Note: A "Delete" section on `/more/data` with the `--danger` text button "Delete all my data" (UX §6.12) opens the sheet (title "Delete all your data?" from UX; body = AC38 copy). [Delete permanently] uses `--danger` as background with `--on-primary` text (contrast ≥ 4.5:1 in both themes); `isDeleteConfirmed` = trimmed, upper-cased input equals `DELETE`. [Export backup first] runs `exportJson` (failure shows the export failure copy). Mechanical copy choices: "Deleting…" while it runs and "Couldn't delete your data. Try again." for a non-blocked failure. Small `.data-danger-button` / `.data-delete-confirm` rules added to `app/app.css`. For the phase exit, `test/e2e/a11y.spec.ts` gained an axe run on `/more/data`, the restore preview (real file chooser) and the delete sheet, asserting the URL stays `/more/data`.
- Note (phase exit, 2026-11-09): Exit criteria verified — RTL (by role/label) for T6, T19, T34, T35 UI parts plus outcomes and the `/welcome` entry: `npx vitest run src/features/data-transfer` (34 tests); axe clean (no serious/critical) on `/more/data`, the restore preview and the delete sheet at 390 and 360, with the URL staying `/more/data` (`test/e2e/a11y.spec.ts`). Also clean: `npm run lint`, `lint:copy`, `typecheck`, build + `REQUIRE_DIST=1` script checks; unit suite 1,922 tests (one unidentified failure in the first of three full runs that did not reproduce in the next two — likely a timing-sensitive test under load); Chromium E2E 152/152. Spec ACs ticked: AC1, AC4, AC6, AC7, AC14–AC16, AC18–AC20, AC22, AC24–AC26 (AC26's goal re-evaluation has no handler until spec 009, per the plan's risk note), AC32, AC34, AC36–AC38, AC40. Remaining: AC17 (E1 golden test) and AC39 (E2 offline delete-all E2E).

## Phase E — Golden fixtures, E2E & docs
Goal: the v1 export format is frozen and proven end to end · Exit criteria: every golden file imports on every build; round-trip deep-equal passes; E2E T1, T36, T38 pass at 390×844 offline with network guard; docs merged.
- [x] 007-E1 — Consolidate and freeze golden v1 fixture; chain and round-trip tests (high-risk: export format)
  - Files: `src/test/fixtures/export/v1.json`, `src/test/fixtures/export/v1-minimal.json`, `src/application/transfer/golden.test.ts`, `src/application/transfer/round-trip.test.ts`
  - Do: Merge the 004/005/006 fixture rows into one `v1.json` covering every table (incl. profile with care team, stage history, tombstones, settings with hidden symptom codes); test iterates `v{1..CURRENT}.json` through detect → upgrade → normalize → validate; round-trip export → wipe → Replace → export deep-equal; document that golden files are never edited after v1 release.
  - Tests: import T16, T26.
  - Satisfies: AC17, AC27
  - Note: Golden files are not edited in place — `.claude/rules/testing.md` ("golden exports … kept forever") and the user-approved 005 review follow-up (SF-2: split instead of editing `v1.json`) forbid it (coordinator/user decision 2026-11-09, option 1). So `v1.json`, `v1-005.json`, `v1-006.json` and the other goldens stay unchanged, and a new combined `src/test/fixtures/export/v1-full.json` holds the 006 rows plus the full profile with care team, the 003 stage history (with its tombstone; the open Soft entry ends where the 006 Full liquid entry starts, a regress), a deleted meal and hidden built-in + custom symptom codes. `exerciseSessions` and `goals` stay empty (v2 tables with stub schemas; a stub row would become invalid when 008/009 finalize them). `golden.test.ts` runs every `v*.json` through detect → upgrade → normalize → strict validation (no errors, no warnings, derived fields already consistent) and checks `v1-full.json`'s coverage; `round-trip.test.ts` uses `v1-full.json` (Replace → export → wipe → Replace → export, deep-equal, reconcile included). The "never edited after release" rule is stated in `golden.test.ts` and in EXPORT_FORMAT.md (E3).
- [x] 007-E2 — E2E: export, delete all, offline
  - Files: `test/e2e/data-transfer.spec.ts`, `test/e2e/data-transfer-offline.spec.ts`
  - Do: T1 export backup → download/share stub receives `healthtracker-backup-<date>.json`; import that file with Replace; T36 delete all → `/welcome`, reload offline still opens, IndexedDB empty, no key, new `deviceId`; T38 export, import and delete all with `context.setOffline(true)` and the network guard.
  - Tests: E2E (Playwright `mobile-390`, Chromium + WebKit).
  - Satisfies: AC1, AC39, AC41
  - Note: Run on Chromium `mobile-390` and `mobile-360` only — WebKit can't be installed in this workspace (user-approved; the WebKit projects stay configured for the user's Mac). Both specs use the real file chooser and real downloads (headless Chromium has no file Web Share, so the FileSink takes the download branch — the share branch is unit-tested in B1), a fixed clock in America/Chicago, `retries: 1` like the other offline specs, and the combined golden `v1-full.json` as the restore source. T1: restore the golden → export JSON (name, "Backup ready.", "Last backup: today", file content) → restore that exported file with Replace → More shows the last backup. T36: a synthetic key in `secrets`, then delete all → `/welcome`, offline reload opens `/welcome`, user tables / `secrets` / `backups` / `drafts` empty, a new `meta.deviceId`. T38: offline restore, JSON and CSV exports (zip signature checked; fflate chunk from the precache) and delete all, under the network guard. 12/12 passed with `--repeat-each=2 --retries=0`.
- [x] 007-E3 — Documentation
  - Files: `docs/platform/EXPORT_FORMAT.md` (new, DM-007-3), `docs/USER_GUIDE.md`, `docs/platform/DATA_MODEL.md` (§3.13 meta keys, §7), `docs/platform/SCHEMA_HISTORY.md`, `docs/ux/000-app-ui.md`, `docs/ROADMAP.md`, `docs/specs/007-export-import.md` (AC checkboxes), PR note for the `fflate` dependency
  - Do: Export format reference (envelope, tables, CSV files and columns, derived columns, versioning procedure for later specs); user guide "Back up, restore, delete"; record `lastExportAt`/`lastImportAt`/`backups.label`; UX copy deltas (Combine wording, Undo last restore, problem list, drafts warning, sharing warning).
  - Tests: `npm run lint:copy`.
  - Satisfies: Definition of Done (docs), DM-007-3
  - Note: New `docs/platform/EXPORT_FORMAT.md` (envelope, never-exported data, import pipeline and Combine rules, CSV files/columns/computed columns, versioning procedure incl. "golden files are never edited", the `fflate` decision). DATA_MODEL §3.13 already listed `lastExportAt`/`lastImportAt`/`backups.label`; §7 now links EXPORT_FORMAT and restates them. SCHEMA_HISTORY: spec 007 entry (no Dexie bump, exportVersion 1 frozen, `v1-full.json`). USER_GUIDE: "Back up, restore, delete". UX §6.12 and D-20: the spec 007 copy deltas and the copy chosen during D1–D4. ROADMAP: 007 → In review. Spec ACs: AC17 and AC39 ticked (all 41 now). `npm run lint:copy` passes. PR note for the dependency (no PR is opened in this workspace; text for it): "Adds `fflate` 0.8.3 (MIT, ~8 kB gz for zip, no dependencies, offline) for the CSV spreadsheet zip, lazy-loaded on first CSV export so it isn't in the initial bundle (`scripts/check-bundle-chunks.test.ts`); chosen over JSZip and a hand-rolled zip per spec 007 B2."
- Note (phase exit, 2026-11-09): Exit criteria verified — `golden.test.ts` imports every golden file (8 incl. `v1-full.json`) through the chain; `round-trip.test.ts` deep-equal; E2E T1, T36, T38 pass at 390×844 and 360×740 (offline, network guard), Chromium only (WebKit unavailable here, user-approved); docs merged. Final run: `npm run lint`, `lint:copy`, `typecheck`, `npm run build` + `REQUIRE_DIST=1` checks clean; unit suite 1,933/1,933; Chromium E2E 158/158. Done checklist: ACs, tests (Chromium E2E only), docs and ROADMAP ticked; `code-reviewer` and `regression-impact-analyzer` remain for the review stage. Flaky test found while preparing this phase: spec 005 `SymptomsManager.test.tsx` raced the live hidden-codes query (failed ~1 in 4 full runs); fixed in the test (`test(005): …`).

## AC coverage
| AC | Task(s) |
|---|---|
| AC1 | 007-B1, 007-B2, 007-D1, 007-E2 |
| AC2 | 007-A1, 007-B2 |
| AC3 | 007-B2 |
| AC4 | 007-B1, 007-B2, 007-D1 |
| AC5 | 007-B2 |
| AC6 | 007-B1, 007-B2, 007-D1 |
| AC7 | 007-B4, 007-B6, 007-D1 |
| AC8 | 007-B3 |
| AC9 | 007-B3, 007-B4 |
| AC10 | 007-B3 |
| AC11 | 007-B5 |
| AC12 | 007-B6 |
| AC13 | 007-B6, 007-D1 |
| AC14 | 007-C2, 007-D2 |
| AC15 | 007-A1, 007-C2, 007-D2 |
| AC16 | 007-A1, 007-C2, 007-D2 |
| AC17 | 007-A1, 007-E1 |
| AC18 | 007-A2, 007-C2, 007-D2 |
| AC19 | 007-A2, 007-C2, 007-D2 |
| AC20 | 007-C2, 007-D2 |
| AC21 | 007-A2, 007-C2 |
| AC22 | 007-C3, 007-D3 |
| AC23 | 007-C1, 007-C3 |
| AC24 | 007-C3 |
| AC25 | 007-C3, 007-D3 |
| AC26 | 007-C4, 007-D3 |
| AC27 | 007-C3, 007-E1 |
| AC28 | 007-A3, 007-C4 |
| AC29 | 007-A3 |
| AC30 | 007-A4 |
| AC31 | 007-A4 |
| AC32 | 007-A4 |
| AC33 | 007-A4 |
| AC34 | 007-A3, 007-C2, 007-D2 |
| AC35 | 007-C4 |
| AC36 | 007-C5, 007-D1 |
| AC37 | 007-C1, 007-C5, 007-D1 |
| AC38 | 007-D4 |
| AC39 | 007-C6, 007-E2 |
| AC40 | 007-C6, 007-D4 |
| AC41 | 007-C6, 007-E2 |

## Risks & mitigations
- **High-risk: `src/db` and the export format (A1, B2, C1, C3–C6, E1).** A bad restore or delete is the worst failure.
  Mitigations: pure planner with exhaustive unit tests; mandatory `pre_import` snapshot before any write; single
  atomic transaction with injected-failure test; undo of last restore; round-trip deep-equal; `regression-impact-analyzer`.
- **Golden v1 fixture freeze:** 004–006 add rows in parallel; E1 consolidates and freezes it at v1 release. After that
  any exported-shape change requires `exportVersion 2` + importer step + new golden file (ADR-0006).
- **Strict validation (Q-007-2 ruling)** means hand-edited or newer-build files are refused; copy explains, nothing
  changes. Settings with unknown `modules` keys are rejected unless an importer step handles them.
- **Open questions implemented as proposed, pending confirmation:** Q-007-1 (Combine = LWW, copy changed from UX D-20),
  Q-007-4 (README includes identity details and care-team phones by default), Q-007-5 (`/welcome` restore is Replace
  only).
- **Spec gap — reconcile job for food usage:** AC26 requires `useCount`/`lastUsedAt` recompute after import, which spec
  004 doesn't define; C4 adds it as an `import.completed` reconcile job computed from live meals (no new data fields).
- **Spec gap — v2 tables in v1:** `exercise_sessions.csv`/`goals.csv` columns and goal `rule.params.foodId` remap
  depend on specs 008/009 shapes that are built later behind flags; v1 writes header-only CSVs from those specs'
  column lists, and the remap is tested on a synthetic goal row. Re-verify when 008/009 land.
- **Spec gap — reconcile "goals re-evaluated":** goals handlers exist only when module `goals` is enabled (v2); v1
  reconcile runs without them.
- **Delete-all vs 001 `db/reset.ts`:** 001's text purges SW caches; the architect ruling (Q-007-3) keeps the Workbox
  precache. C6 updates `reset.ts` and its test accordingly.
- **Memory on large files:** export builds per-table Blob parts; import is capped at 50 MB; perf tests guard budgets.
- **iOS share sheet quirks:** FileSink falls back to download; E2E uses a stub, manual phone check required.

## Rollback / data safety
- No user-entity schema change; only infra additions (`meta.lastImportAt`, `backups.label`), never exported, so
  reverting needs no migration.
- Restore never writes before confirmation; always snapshots first (ring of 2); runs in one atomic transaction; and is
  undoable via "Undo last restore" (which itself snapshots, so it can be undone). Optional user-facing backup export is
  on by default.
- Delete-all is hard by design but gated by typed confirmation and offers "Export backup first"; it never runs while
  another tab holds the DB (blocked → nothing deleted).
- If an export bug ships, existing data is untouched (export is read-only); fix forward and keep golden files.

## Verification
- `npm run lint && npm run lint:copy && npm run typecheck && npm test && npm run build && npm run test:e2e`
- Perf smoke: JSON export < 3 s, validate + Replace < 5 s, Combine < 8 s on the two-year dataset (`npm test -- src/test/perf`, ×3 in CI); bundle check that `fflate` is lazy.
- Manual on a phone (installed PWA, airplane mode): export a JSON backup through the share sheet and cancel once
  ("Last backup" unchanged); export the CSV zip and open it in a spreadsheet app (labels, BOM, local times, README);
  restore the backup with Replace (with and without "Save a backup first"), then "Undo last restore"; Combine the same
  file twice ("Nothing new to add."); try an invalid file and a hand-edited newer-version file; Delete all my data →
  `/welcome`, still opens offline, no profile, no AI key.

## Done checklist
- [x] All 41 acceptance criteria in docs/specs/007-export-import.md are met and checked off.
- [x] Tests per `testing.md` pass (domain unit, service with fake-indexeddb and fixed Clock, migration/import round trips for every golden file, privacy secret scan, perf smoke, RTL, E2E at 390×844 incl. offline); `npm run lint` and `npm run typecheck` clean.
- [ ] `code-reviewer` run with no open blocking findings.
- [ ] `regression-impact-analyzer` run (touches `db/`, `domain/merge`, export format).
- [x] Docs updated: `docs/USER_GUIDE.md` (backup/restore/delete), `docs/platform/EXPORT_FORMAT.md`, DATA_MODEL, SCHEMA_HISTORY, UX deltas; `fflate` noted in the PR.
- [x] `docs/ROADMAP.md` status updated.
