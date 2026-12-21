# Regression impact — 003 Diet stages

Date: 2026-10-25 · Analyzer: `regression-impact-analyzer` skill · Scope: `git diff --name-only main...HEAD`
(87 files) · Companion review: [003-diet-stages-review.md](003-diet-stages-review.md)

## Change summary
Spec 003 adds:
- The diet-stage reference (codes and order are a persistent contract).
- The full `DietStageEntrySchema` (it replaces the 001 stub).
- Pure history logic in `domain/diet/`: `stageAt`, `stageOnDate`, `endOfLocalDay`, `startInstantFor`,
  `deriveDirection`, `periodDays`, the invariants, `repairHistory` and the planners.
- `DietStageEntriesRepository` (`listLive`, `getOpen`) and `DietStageService` (set, change, edit, delete, undo,
  `repairAfterImport`).
- The stage UI: the Today badge, `/progress/stage`, the change flow, entry edit, `/more/stages`, and Journal row
  components.

It changes shared code from 001 and 002:

| Shared surface | Change in 003 |
|---|---|
| `application/events/domain-events.ts` | `dietStage.changed.stageCode` is now typed `StageCode` (the application layer imports `domain/reference`) |
| `application/reconcile.ts` | `ReconcileTrigger` gains `import.completed` |
| `app/services.ts` | Registers the `diet.repairHistory` job; subscribes `import.completed` → `reconciler.run('import.completed')` |
| `app/modules.ts` (`diet` module) | Contributes routes, a More row (order 30), a `today-header` badge (order 20, after the day counters) and the existing Stage segment |
| `app/shell/ProgressScreen.tsx` | Gains `ProgressFrame` (header plus segmented control) for module screens mounted at a segment path |
| `features/diet-stages/index.ts` | 002's placeholders replaced by the real `StagePicker`, `useSetInitialStage` and `useCurrentStageLabel`, with the same signatures, plus new exports |
| `features/onboarding/components/SetupStage.tsx` | Shows "Current: …" when a stage exists; Next then only records the step (user decision 2026-10-25) |

There is no Dexie bump. `exportVersion` stays 1.

## Impact map
| Changed | Dependents | Feature | Risk | Failure mode | Covered by test? |
|---|---|---|---|---|---|
| `domain/diet/stage-at.ts` `stageAt` / `stageOnDate` | **004** `MealService.logMeal` (stage for the stage-check note and the Alert `stageCode` snapshot), meal detail and food evidence "stage at the time"; **009** metric `diet.stageOrder` (point, `t = min(end of endDate, now)`); **010** exposures by stage, chart bands; **011** current stage in `StageCheckInput`; Journal day label | meals, goals, reports, ai-notes | **High** (central contract) | Half-open interval `[startedAt, endedAt)`; `undefined` before the first entry and with no history. Every consumer must handle `undefined` (004 note "no stage", 009 `null` → unknown, 010 "No stage set" bucket). Each call filters and sorts, so 010 should build a sorted index once per report (performance budget, ARCH §14). | `stage-at.test.ts` (boundaries, DST night, tombstones, before first); `stage-on-date.test.ts` |
| `domain/reference/diet-stages.ts` (`STAGE_CODES`, `stageOrder`) | 004 `Food.earliestStage` comparison; 009 `reach … gte target 1–7`; 011 allowlisted `stageCode`; 007 CSV `stage_code`/`stage_name` | foods, goals, export, ai | Med | Codes and order are permanent. Renaming or reordering one needs a migration plus an import upgrade step, and changes goal targets. | `diet-stages.content.test.ts`, `direction.test.ts` (7×7) |
| `DietStageEntrySchema` (strict, `endedAt > startedAt` rule) | Repository, export `tables.dietStageEntries`, 007 import validation, golden `v1-stage-history.json` | export/import | Med | An imported row with `endedAt ≤ startedAt` fails schema validation, so the whole import is rejected and never reaches repair. 007 must decide whether to reject the import or drop the bad `endedAt` before validating. Any new field after v1 needs a `.default()`. | `diet-stage-entry.test.ts`, golden v1 fixture |
| History invariants + planners (`finalize` re-checks the *whole* history) | Every stage mutation; 007 merge import | diet stages | **High** for 007 | An already-broken history (merge import, wrong device clock) makes *every* mutation fail with `invariant` until repaired. Repair runs only on the in-memory, 500 ms-debounced `import.completed` (review SF-1, reproduced). Invariant (e) `future_start` is never repaired (nit). | `history-invariants.test.ts`, property test, `reconcile.diet.test.ts`. No test starts a mutation from a violating history. |
| `diet.repairHistory` job + `import.completed` subscription in `app/services.ts` | **007** `TransferService` must emit `import.completed {mode}` only after commit; 009 goals `reevaluateAll` on the same event | import, goals | Med | Repair and the goal re-evaluation are separate subscribers with no ordering. 009 could evaluate milestones against the unrepaired history, then not again, because repair emits `dietStage.changed` only when it writes. 009 should also listen to `dietStage.changed` (it does per its trigger table). Verify the order in a 007/009 integration test. | `reconcile.diet.test.ts` |
| `dietStage.changed {entryId, stageCode}` | 009 goal runner (milestones); a future 004 "stage-change reminder" if added; 011 none (notes are never re-evaluated, AC26) | goals | Med | Not emitted when an Undo empties the history (review SF-2). The payload has no "previous stage", so consumers must re-read the history. | `diet-stage-service.test.ts` |
| `ReconcileTrigger` + `import.completed` | 001 lifecycle triggers; future `app.resumed` (009) | reconcile | Low | Each job must filter on its trigger (the repair job does). The jobs of *every* enabled module run for each trigger, so 009 jobs that ignore the trigger would run on import too. | `reconcile.test.ts`, `reconcile.diet.test.ts` |
| `ProgressFrame` | 004 Foods segment (`/progress/foods`), 009 Goals segment, 010 Reports segments | progress | Low | Module screens at a segment path must wrap themselves in `ProgressFrame`, or they lose the segmented control. The `/progress/:segment` shell still serves segments that don't have a module route. | `router.test.tsx`, `StageScreen.test.tsx` |
| Today header slot (badge order 20 after counters order 10) | 005/006 header items, if any | Today | Low | Slot ordering is by number only. Agree on an order range per module. | `StageBadge.test.tsx`, Today RTL |
| `features/diet-stages` public index (`StagePicker`, `useCurrentStage`, `useStageHistory`, labels, `StageAbout`, Journal rows) | 002 onboarding; **004** meal form stage hint and food detail ("typical from stage"); Journal spec (AC17) | meals, journal | Low | Other *features* should read the stage through this index (hooks) or `domain/diet` (pure). Services (004, 009, 010) must use `domain/diet/stage-at` plus the repository, not feature hooks. | RTL suites |
| `SetupStage` (002) with an existing stage | onboarding resume and Back | onboarding | Low | Fixed the 002 retry-stuck risk. With a stage set, step 3 can't change it (Change stage is the path). | `SetupStage.test.tsx`, `onboarding-flow.test.tsx` |
| Change, edit and undo UI (`stage-undo.ts` in-memory hand-off) | Stage screen only | diet stages | Low | Undo is lost on reload (accepted; the snackbar is gone anyway). | `ChangeStageSheet.test.tsx`, `StageEntryEdit.test.tsx`, E2E `stage-change.spec` |

## Data impact
- **Existing user data affected?** None released. `dietStageEntries` was an empty v1 table, and the stub schema was
  replaced before v1 shipped.
- **Migration needed?** No. There is no index change, and the existing `startedAt` and `updatedAt` indexes are used
  (`listLive` uses `orderBy('startedAt')`).
- **Export format changed?** The shape of `tables.dietStageEntries` is now final for `exportVersion 1`, tombstones
  included. New golden file `src/test/fixtures/export/v1-stage-history.json`, with a regress, a same-stage repeat and a
  tombstone, must import forever. Spec 007 adds the CSV `diet_stage_entries.csv`.
- **Permanent contracts introduced:**
  - Stage codes and order 1–7.
  - Direction codes `start|advance|regress|change`.
  - Draft id `stage-change-note`.
  - Reconcile job id `diet.repairHistory`.
  - The half-open `stageAt` semantics.

## Required before merge
None of these block merging 003. Each must be done before the spec in brackets:
- **Before 004:**
  - Call `stageAt(entries, eatenAt)` in the service, from `listLive()` read in the same transaction as the meal write,
    and snapshot `stageCode` on the Alert (AC25).
  - Display "stage at the time" via `stageAt` at render (AC27).
  - Handle "no stage".
  - Add the co-owned `meal-service.stage.test.ts`.
- **Before 007:**
  - Fix SF-1: repair on `app.started` too, or self-heal in `execute()`.
  - Decide how imported rows that fail `DietStageEntrySchema` are handled.
  - Order `import.completed` handling between repair and goal re-evaluation.
  - Round-trip `v1-stage-history.json`.
  - Close AC29 end to end.
- **Before 009:**
  - Fix SF-2, or listen for "history emptied".
  - `diet.stageOrder` = `stageOrder(stageAt(entries, min(endOfLocalDay(endDate), now)))`.
  - Re-evaluate on `dietStage.changed` and `import.completed`.
- **Before 010:** build a sorted stage index once per report, not one `stageAt` sort per meal. Check the two-year
  performance budget.
- **Journal spec:** place `StageJournalRows` and `StageDayLabel` per day row to close AC17.
- **Manual checks on a device:**
  - Count 4 taps for a change from Today.
  - Backdate across a DST weekend (America/Chicago, 2026-11-01).
  - Edit a start date so it is before the previous stage started, and check the bounds message.
  - Delete the current entry, then Undo.
  - Use VoiceOver and TalkBack on the picker (radiogroup, "current", the About disclosures) and the badge name (nit).

## Recommended regression run
```
npm ci
npm run lint && npm run lint:copy && npm run typecheck
npm test                     # 112 files / 821 tests at 003
npm run build
REQUIRE_DIST=1 npx vitest run scripts/check-sw.test.ts scripts/check-csp.test.ts scripts/check-bundle-urls.test.ts
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers npx playwright test --project=mobile-390 --project=mobile-360
```
Targeted subsets:
- Stage domain and service: `npx vitest run src/domain/diet src/domain/reference src/domain/schemas/diet-stage-entry.test.ts src/application src/repositories/dexie/diet-stage-entries-repository.test.ts`.
- Stage UI and onboarding: `npx vitest run src/features/diet-stages src/features/onboarding src/app`.

E2E scenarios to keep green:
- `stage-change.spec`: change in 4 taps with Undo, backdate, edit and delete with Undo.
- Onboarding with step 3 both set and skipped.
- Stage routes in `privacy-urls` and `a11y`.
- The 001 and 002 suites.

Results at review time (2026-10-25):

| Check | Result |
|---|---|
| lint | Pass |
| lint:copy | Pass |
| typecheck | Pass |
| test | 821/821 pass |
| build | Pass |
| Chromium E2E | 116/116 pass |
