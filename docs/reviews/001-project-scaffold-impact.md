# Regression impact — 001 Project scaffold

Date: 2026-10-24 · Analyzer: `regression-impact-analyzer` skill · Scope: `git diff --name-only main...HEAD` (267 files)
Companion review: [001-project-scaffold-review.md](001-project-scaffold-review.md)

## Change summary
This is the first code in the repository, so nothing that already exists can regress. Instead, this report looks at
what specs 002–011 will *build on*, and where an assumption made in 001 could break them later. Spec 001 delivers:
- `src/db`: Dexie `HealthDb` v1, with all 16 tables as a permanent contract. It also adds the open sequence, the
  pre-migration snapshot, recovery export, version-change handling and reset.
- `src/repositories`: the base repository (validate, stamp, change row, soft delete, `bulkUpsert`), singleton, meta and
  draft repositories, and the UnitOfWork.
- `src/domain`: common schemas, the settings schema, strict *stub* entity schemas, the `ExportEnvelopeV1` schema and
  pure builder, `localDateOf`, and unit enums.
- `src/application`: the event bus and `DomainEvent` union, the module registry and flags, reconcile, `SettingsService`,
  and ports (clock, ids, file sink, secret store, AI client, storage persist).
- Shared `src/ui`: BottomNav, Sheet, Snackbar, ScalePicker, SegmentedControl, DateTimeField, StickySaveBar, ListRow,
  Disclosure, EmptyState, LiveRegion and the tokens.
- PWA: a precache-only Workbox service worker, `registerType: 'prompt'`, the UpdateRow, plus the CSP meta tag and
  `_headers`.

## Impact map
| Changed (001) | Dependents (001 code → later specs) | Feature | Risk | Failure mode | Covered by test? |
|---|---|---|---|---|---|
| `application/modules/module-registry.ts` `isEnabled` | `app/providers.useEnabledModules` → router, BottomNav sheet, More, Progress; event-handler gating; reconcile gating → **009 goals**, 008, 010, 011 | goals, exercise, reports, ai-notes | **High** | **Confirmed defect:** shared deps ("diamond") return false (review SF-1), so a module with `dependsOn` can silently disappear. ARCH §5 also says goals depends on *any* metric module, but the code requires *every* listed module. | Only the unmet-dependency case is tested. No diamond test and no "any-of" semantics. |
| `app/App.tsx` router `useMemo([key])` | Every route; **002** setup flow and Ostomy/Bowel toggles; 008/009/010 enablement via Settings | profile, settings, all screens | **High** | When enablement changes, the route tree remounts, form state is lost and the old router leaks (SF-3) | No |
| `db/open.ts` + `db/snapshot.ts` (pre-migration path) | First Dexie bump (**011** adds `aiNoteCache` in v2; any earlier index change) | all user data | **High** | A snapshot failure (quota) gives the generic error loop with no export (SF-2). The snapshot doubles the stored data during upgrade. | The upgrade-failure path is tested (AC15). Snapshot failure is not. |
| `db/versions/v1.ts` `stores` | All repositories in 002–009; DATA_MODEL §4 queries | all | Med | The strings are permanent. Any index that 004–010 need and is missing (e.g. `[localDate+…]` compounds, or `dailyHealth` one-per-day) requires v2 with a migration and fixtures. `dailyHealth.localDate` is not unique, so 006 must enforce one live row per day in its service. | `database.test.ts` compares the schema; e2e smoke checks the 16 tables |
| `repositories/dexie/base-repository.ts` | Every entity repository in 002–009; import (007) | all | **High** | (a) `uow.run` scopes must include `changes`, or writes fail (SF-4). (b) softDelete/restore re-validate old-shape rows against the current schema, so they become undeletable after a field is added (SF-5). (c) `bulkUpsert` keeps local tombstones on non-preserving import (SF-6). (d) `all()` loads the whole table, which is too slow for two-year datasets in reports. | AC11–AC14 are tested. (a)–(d) are not. |
| `repositories/types.ts` `Repository<T>` | 002–009 repos and services; 007 envelope builder (`all({includeDeleted:true})`) | all | Low | The contract is stable. Query methods are added per repository. | Via base-repository tests |
| `domain/schemas/*` stubs (strict `BaseEntitySchema`) | 002 profile, 003 dietStageEntry, 004 food/meal/alert, 005 reaction/customSymptom, 006 dailyHealth, 008, 009 | all | Med | Stubs reject unknown keys, so each owner spec *must* replace its stub before it writes rows. Once rows exist, any new required field needs `.default()` or a migration (export round-trip, SF-5). `PatientProfile.onboardingCompletedAt` is read by `FirstRunGuard`: 002 must keep the field name. | `common.test.ts`, `settings.test.ts` |
| `domain/schemas/settings.ts` | `SettingsService`, Preferences, registry `modules`, 002 `dayCounters`, 005 `reactionWindowMinutes`, 011 `ai` | settings | Med | The schema is strict, so 002's `dayCounters` must have a `.default()`. Otherwise the golden export `v1-minimal.json` and existing rows fail to parse. The `modules['ai-notes']` override is documented as ignored but not yet enforced (011). | Yes (defaults, theme) |
| `domain/schemas/export-envelope.ts` + `domain/transfer/build-envelope.ts` | `db/snapshot`, `db/recovery`, `application/transfer/envelope-builder` → **007** export/import | export/import | Med | `exportVersion 1` is frozen. Import must upgrade older shapes through a pure chain (ADR-0006). `ExportEnvelopeV1Schema` is built from the *current* entity schemas, so a golden v1 file must keep validating through every later schema change, or 007 needs a raw-v1 parser plus an upgrade step. `dbVersion` allows non-integers (Dexie may report fractional versions). | `envelope-builder.test.ts` (AC37), `export-envelope.test.ts`, golden `v1-minimal.json` |
| `domain/dates/local-date.ts` | `app/lifecycle` day rollover, RecoveryScreen file name → 004/005/006/008 `localDate` derivation, 009 metrics, 010 reports | all day grouping | Med | This is the canonical day function. Changing it moves entries between days. It is pure and tested for DST and the date line. | Yes |
| `application/events/*` | Registry handler wiring → 004–009 services, 009 goal triggers, 011 alerts | goals, alerts | Med | Fan-out is synchronous and handler errors are swallowed and logged. `app.resumed` is in the union but never emitted, and 009 relies on it (plan Risks). | `event-bus.test.ts`, settings emit-after-commit test |
| `application/reconcile.ts` | `app/lifecycle` → 009 goal evaluation, 011 refinement retries | goals, ai-notes | Med | Runs for different triggers can overlap (SF-7), so the same job can run twice concurrently. | Per-trigger debounce tested; cross-trigger overlap not tested |
| `features/_shared/useDraft.ts` + `DraftRepository` | Every form: 002 setup, 004 meal, 005 reaction, 006 check-in, 008 exercise, 009 goal | all forms | Med | Router remounts (SF-3) depend on the unmount flush to keep input, which works. The draft is read once on mount and not refreshed. One row per `formId`, so forms must choose stable ids (for example, include the entry id when editing). | AC35/AC36 tests, including flush on unmount |
| `ui/DateTimeField` | 004 meal time, 005 reaction time, 008 exercise start | meals, reactions, exercise | Low–Med | The "Yesterday" label is wrong on DST days (SF-8). The datetime-local input in an ambiguous fall-back hour resolves through `TZDate`. | RTL tests; no DST cases |
| `ui/ScalePicker`, `SegmentedControl`, `Sheet`, `Snackbar`, `StickySaveBar`, `BottomNav`, `ListRow`, tokens | 005 severity, 006 check-in scales, 004 sheet/repeat, all undo snackbars, all forms | all | Low | These carry shared a11y behavior: radiogroup and arrow keys, focus trap and focus return, a timer of at least 10 s that pauses on focus, and a disabled reason. A change here regresses every screen at once. | RTL tests for each; axe helper exists, but no E2E calls it yet |
| `app/shell/QuickAddSheet`, `ProgressScreen`, `MoreScreen` (registry contributions) | 004 add tiles and Repeat slot, 003/004 progress segments, 002/005/007 More rows | navigation | Low | These render whatever is enabled. They are affected by SF-1 and SF-3. | RTL + E2E shell |
| Service worker (`vite.config.ts` VitePWA, `app/pwa/register.ts`) | Every release; 011 must keep `api.anthropic.com` out of SW caches | offline, updates | Med | The worker is precache-only, with `navigateFallback` set to `/index.html`. A future `runtimeCaching` entry would break AC29 and the privacy rule. An update that ships with a Dexie bump: the old tab gets versionchange and shows the stale notice. The new bundle only loads after the user taps "Restart app", or after every tab closes. | `check-sw.test.ts`, `update.spec.ts`, `offline.spec.ts` |
| CSP (`index.html`, `public/_headers`) | 010 charts (OQ-001-3: no `<style>` injection), 011 Claude API (`connect-src`) | reports, ai-notes | Med | A chart library that injects `<style>` breaks silently under `style-src 'self'`. A new origin needs an ADR. | `check-csp.test.ts`, `check-bundle-urls.test.ts` |
| `test/e2e/fixtures.ts` network guard | Every E2E spec; 011's mocked Anthropic test | privacy | Low–Med | `page.route` may not see requests that go through the service worker (review nit). | `network-guard.spec.ts` (`test.fail` self-test) |
| `db/reset.ts` | 007 "Delete all my data" | deletion | Low | Other tabs show the "newer version" copy, not a deletion message. The precache is kept on purpose. | `reset.test.ts` |

## Data impact
- **Existing user data affected?** No. This is the initial create (Dexie v1 = IndexedDB 10), with no prior release.
- **Migration needed?** No. The v0→v1 chain is a test-only harness that proves the snapshot and recovery path. The
  first real migration (v2) will be the first production run of `beforeUpgrade`. Fix SF-2 before it ships.
- **Export format changed?** It is created: `exportVersion 1`, `format: 'healthtracker-export'`, 11 user tables,
  tombstones included. Infrastructure tables are never exported (AC37). The golden fixture
  `src/test/fixtures/export/v1-minimal.json` must stay importable forever (keep it, and add richer v1 goldens as each
  entity schema is finalized in 002–009).
- **Permanent contracts introduced:** `DB_NAME`, the v1 `stores` strings, `MODULE_IDS`, the `EXPORT_FORMAT` and
  `EXPORT_VERSION` constants, the singleton ids `settings` and `patient-profile`, the `ht.progressSegment` localStorage
  key, and the `meta` keys (`deviceId`, `dbCreatedAt`, `storagePersisted`, `migrationLog`).

## Required before merge
None of these block merging 001. Each one must be in place before the spec that depends on it:
- **Before 002:** fix router disposal and remounting (SF-3), and add an RTL test that toggles a module while a form
  route is mounted. Add `dayCounters` to Settings with a `.default()`, and test that `v1-minimal.json` still parses.
- **Before 003/004:** make `UnitOfWork` always include `changes` (SF-4). Fix the DST "Yesterday" label and add DST
  cases (SF-8).
- **Before 007:** decide how merge import treats tombstones (SF-6), with tests. Add round-trip tests from the golden v1
  export through the current schemas.
- **Before 009:** fix the diamond in the registry and decide between "any" and "all" for `dependsOn` (SF-1). Serialize
  reconcile across triggers (SF-7). Emit `app.resumed` (spec gap).
- **Before the first Dexie bump (v2 / 011):** handle snapshot failure on the RecoveryScreen (SF-2). Add a test for an
  old-shape row going through softDelete and restore (SF-5). Add the v1 fixture and full-chain test, as `data-model.md`
  requires.
- **Tests to add now (cheap):** registry diamond and chain cases; `bulkUpsert` against an existing tombstone;
  reconcile with overlapping triggers; `openDatabase` when `beforeUpgrade` throws.
- **Manual checks on a device (once, before v1 release):** install the PWA to the home screen on iOS Safari and on
  Android Chrome. Go offline and cold-start. Deploy a second build and confirm the "An update is ready" row appears on
  More, and that nothing reloads until **Restart app** is tapped. Check that `navigator.storage.persisted()` reflects
  the browser's state and the storage note appears. Use system font scaling at 200% and dark mode on the 360 px
  layout. Run a WebKit E2E pass (`--project=webkit-mobile-390 --project=webkit-mobile-360`), which CI skips.

## Recommended regression run
For any later change that touches `src/db`, `src/repositories`, `src/domain`, `src/application`, shared `src/ui`, the
service worker or the envelope:
```
npm ci
npm run lint && npm run lint:copy && npm run typecheck
npm test                              # 56 files / 310 tests at 001
npm run build                         # runs check-dist; then the artifact checks:
REQUIRE_DIST=1 npx vitest run scripts/check-sw.test.ts scripts/check-csp.test.ts scripts/check-bundle-urls.test.ts
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers npx playwright test --project=mobile-390 --project=mobile-360
```
Targeted subsets:
- DB / migration: `npx vitest run src/db src/repositories src/test` (snapshot, recovery, open, version change).
- Registry / events / reconcile: `npx vitest run src/application src/app/modules.test.ts src/app/router.test.tsx src/app/lifecycle.test.ts`.
- Shared UI: `npx vitest run src/ui src/app/shell src/features/settings`.

E2E scenarios to keep green: the shell at 360 and 390 px (five nav items of at least 48 px, `aria-current`, focus on
h1, static title). Quick-add opens and closes and returns focus. The nav is hidden on full-screen routes. Offline
reload of every route. The update row appears with no automatic reload. The network guard runs as a self-test.

Results at review time (2026-10-24):

| Check | Result |
|---|---|
| lint | Pass |
| lint:copy | Pass |
| typecheck | Pass |
| test | 310/310 pass |
| build | Pass |
| Chromium E2E | 32/32 pass |
