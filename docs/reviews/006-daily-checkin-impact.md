# Regression impact — 006 Daily check-in

Date: 2026-11-03 · Analyzer: `regression-impact-analyzer` skill · Scope: `git diff --name-only main...HEAD`
(91 files) · Companion review: [006-daily-checkin-review.md](006-daily-checkin-review.md)

## Change summary
Spec 006 adds:
- **Schema:** the final `DailyHealth` schema (DM-006).
- **Reference:** Bristol and ostomy reference content.
- **Pure domain:** unit conversions, check-in red-flag rules (fever, check-in pain, no BM or gas runs, no ostomy
  output or gas) and `effectiveFluidMl`.
- **Repository:** `DexieDailyHealthRepository`, which keeps one live row per date with `upsertByLocalDate`.
- **Service:** `DailyHealthService` (patch autosave, finish, evaluate-only, delete, restore, re-homing) and a
  check-in reconcile job (`app.started`, `day.rolledOver`; today − 2 … today).
- **UI:** the check-in form with sections, the Today card, the Quick-add tile with status, the Fluids override, and
  minimal Journal day contributions.

It changes shared code from 001–005:

| Shared surface | Change in 006 |
|---|---|
| `application/alerts/red-flag-writer.ts` (new) | `writeRedFlagHits` replaces `ReactionService.applyHits` (shared dedup) |
| `application/reactions/reaction-service.ts` | Edit and delete transactions also read `dailyHealth`; re-homing considers the day's check-in after the day's reactions (C5); deps gain `dailyHealth` + `modules` |
| `domain/alerts/red-flag-rules.ts`, `messages.ts` | Check-in rules, `datesToReevaluate`, `isRecentCheckInDate`, `CHECKIN_RECENT_DAYS`; 4 new message keys |
| `domain/aggregates/daily-aggregates.ts` | `effectiveFluidMl(auto, row)` extracted; `buildDailyAggregate` uses it |
| `domain/units/convert.ts` | `toKg`, `toCelsius`, `flOzToMl`, `mlToFlOz` |
| `application/modules/types.ts` | `AddSheetTile.status?`; `CheckInSectionContribution.section?`; new `JournalContribution` (`journal-day` / `journal-add`) and `ModuleDefinition.journalContributions` |
| `app/shell/JournalScreen.tsx`, `QuickAddSheet.tsx` | Render the Journal contributions for `/journal/:date`; tile status |
| `features/ostomy` | Ostomy output section contributed through `checkInSections` |
| `application/ports/meta-keys.ts` | `meta.lastCheckInEvalAt` |
| `src/test/utils/createTestServices.ts` | `dispose()` runs RTL `cleanup()` and awaits a settled `modules.refresh()` before `db.close()` |

There is no Dexie bump. `exportVersion` stays 1.

## Impact map
| Changed | Dependents | Feature | Risk | Failure mode | Covered by test? |
|---|---|---|---|---|---|
| `writeRedFlagHits` + shared `dedupKey` | 005 reactions (now uses it); 006 check-ins; any future red-flag source | alerts | Med | One writer for both entities: a change affects both safety paths. Dedup is by `dedupKey` only (one live alert per rule and day), as intended. | Reaction and check-in service suites |
| Re-homing (C5, both directions) | 005 delete and edit; 006 delete, clear and finish recheck; **007** merge and import (alerts keep `relatedType`/`relatedId` as re-homed); **010** "alerts for this entry" | alerts | Med | A red-flag alert can now point at a different entity type (`reaction` ↔ `daily_health`) than the one that created it. Its stored `message` keeps the original wording ("Noted: fever." on a check-in). Consumers must not derive meaning from `relatedType` alone. Run alerts effectively never re-home (review nit). | Re-homing tests in both services |
| Check-in reconcile (today − 2 … today, `lastCheckInEvalAt`) | Safety net for AC27; 007 import (`import.completed` is *not* a trigger, so imported recent rows aren't evaluated, which matches "imports never prompt") | daily-health | **Med** | The global watermark can skip an unevaluated date (review SF-1, reproduced). | `checkin-reconcile.test.ts`; not the cross-date case |
| `effectiveFluidMl` / `buildDailyAggregate` | 004 Today Fluids tile (now shows the override); **009** metric `fluids.ml` must use the *effective* value; **010** fluid trends | meals, goals, reports | Med | Two numbers now exist: `fluidAutoMl` (computed) and `fluidMl` (effective). 009 and 010 must use `fluidMl` for the user's total and `fluidAutoMl` only for "from N drinks" display. A soft-deleted check-in drops its override. | `daily-aggregates.test.ts`, `useDailyAggregate` tests |
| `DailyHealth` schema (temperature and weight as value + unit, `ostomyOutput`, `bmCount`/`bristolType` rules, `fluidMlOverride` integer ml) | 007 CSV `daily_health.csv` (canonical kg and °C columns via `convert.ts`); 009 metrics (`health.pain`, `sleep.hours`, `body.weight` in kg, `bowel.*`); 010 trends | export, goals, reports | Med | Consumers must convert with `toKg` / `toCelsius`, never compare raw values across units. One live row per `localDate` is enforced only by the repository (the index isn't unique), so 007 import must go through `upsertByLocalDate` or dedupe by date, otherwise a merge creates two live rows for a day. | `daily-health.test.ts`, repository tests |
| `JournalContribution` hook | Future Journal spec; 004/005 entries (no Journal rows yet); 008 exercise | journal | Low | Only `/journal/:date` renders contributions, and `/journal` is an empty state. A later Journal spec must keep both slots, or migrate the contributions. | `CheckInJournal.test.tsx` |
| `AddSheetTile.status`, `CheckInSectionContribution.section` (typed `unknown`) | 008 exercise tile; ostomy and bowel sections | Quick-add, check-in | Low | Cast at render time, so a wrong component type fails only at runtime. | RTL |
| Test harness `dispose()` change | Every service and RTL test | tests | Low | Avoids `DatabaseClosedError` after a test ends by awaiting a refresh. It also *hides* app-side unawaited refresh failures from tests (review SF-2). Tests calling `dispose()` must not unmount UI they still assert on. | Whole suite (1,645 tests) |
| Module-registry refresh error handling (unchanged code, reported risk) | 002 profile, settings toggles, 007 delete-all and import | registry | Low | An unhandled rejection if the DB closes mid-refresh; the state stays stale. | None |

## Data impact
- **Existing user data affected?** None released. `dailyHealth` was an empty v1 table.
- **Migration needed?** No index change. Uses the `dailyHealth.localDate` index, which is not unique. The one-row
  rule lives in the repository.
- **Export format changed?** The shape of `tables.dailyHealth` is final for `exportVersion 1`. New golden file
  `src/test/fixtures/export/v1-006.json`, and `v1.json` is untouched. `meta.lastCheckInEvalAt` is not exported.
- **Permanent contracts introduced:**
  - Bristol 1–7 and ostomy output codes.
  - Message keys `redflag.fever.temperature`, `redflag.severe_pain.checkin`, `redflag.no_bm_gas`,
    `redflag.no_output_gas`.
  - The run dedup key `redflag.no_bm_gas:<run start>`.
  - Reconcile job id `daily-health.checkInRedFlags`.
  - Route `/log/checkin/:date`.

## Required before merge
None of these block merging 006.
- **Recommended now:**
  - SF-1, a per-date reconcile watermark (or no watermark at all).
  - SF-2, a catch and log on registry refresh, with a test.
- **Before 007:**
  - Import daily health by `localDate` with one live row per date (merge must not duplicate).
  - Keep re-homed alerts' `relatedType`/`relatedId`.
  - CSV canonical unit columns.
  - "Delete all my data" must close the DB only after pending refresh and finish work.
  - Round-trip `v1-006.json`.
- **Before 009:**
  - Metrics use `effectiveFluidMl` and converted units.
  - `dailyHealth.saved` (emitted only by `finish`, not autosave) is the goal trigger, so goals don't update on every
    keystroke.
  - The day rollover reconcile already exists.
- **Before 010:** trends use the converted, effective values. Red-flag history must allow for alerts that were
  re-homed between entities.
- **Manual checks on a device:**
  - Check-in in 6 taps.
  - Kill the app mid-check-in, reopen, and check that the notice appears.
  - Use the fl oz and °F displays.
  - Edit yesterday with a fever value.
  - With both bowel and ostomy modules on, confirm both sections show.
  - VoiceOver and TalkBack on the scales and the Bristol sheet.

## Recommended regression run
```
npm ci
npm run lint && npm run lint:copy && npm run typecheck
npm test                     # 205 files / 1,645 tests at 006
npm run build
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers npx playwright test --project=mobile-390 --project=mobile-360
```
Targeted subsets:
- Red flags and check-ins: `npx vitest run src/domain/alerts src/application/daily-health src/application/reactions src/application/alerts src/repositories/dexie src/domain/aggregates src/domain/units`.
- UI: `npx vitest run src/features/daily-health src/features/ostomy src/features/meals src/app/shell`.

E2E scenarios to keep green:
- `checkin.spec`: 6 taps, reload during autosave, a past day from Journal.
- `checkin-offline.spec`.
- The 005 reaction and red-flag suites.
- Axe on the check-in form.

Results at review time (2026-11-03):

| Check | Result |
|---|---|
| lint | Pass |
| lint:copy | Pass |
| typecheck | Pass |
| test | 1,645/1,645 pass |
| build | Pass |
| Chromium E2E | 150/150 pass |
