# Plan — 009 Goals: four types, metric registry, evaluator, confirm flow
Spec: docs/specs/009-goals.md · Branch: feat/009-goals · Release: v2 · Estimate: 8 sessions · Status: Not started
Depends on: plan 008 (exercise sessions, `exercise.*` events, aggregate fields); v1 plans 001 (registry, events, reconcile), 003 (`stageAt`, `dietStage.changed`, `DietStage.order`), 004 (meals/foods, `FoodService.setTolerance`/`resolveOrCreate`, `domain/correlation/exposures.ts`), 005 (reactions, `mealIds`), 006 (`dailyHealth`), 007 (export/import harness, `goals.csv` header).

## Approach
Domain first and pure: finish the Goal/GoalRule schemas, the full metric catalog in `domain/metrics/` over shared `DailyAggregate`s, the logged-day rule and the `food.cleanExposures` "in a row" metric. Then the evaluator (`evaluate.ts`, exhaustive over the five rule kinds with day-closure, unknown-day and decline rules), the transitions table and the copy generator, all with heavy unit tests on synthetic zones. Then `GoalsRepository`, `GoalService` (confirm/decline/pause/end/archive/unmark) and the `GoalRunner` wired to events and reconcile with debounce. UI comes last: list, four builder templates, edit, detail, confirm + reintroduction follow-up, Today card and strip. Export/import, E2E, the 20-goal perf smoke and docs close it out. No Dexie bump (new Goal fields are optional, non-indexed).

## Progress
| Phase | Tasks | Done |
|---|---|---|
| A — Schemas, metric catalog, exposures | 6 | 0 |
| B — Evaluator, transitions, copy | 6 | 0 |
| C — Repository, services, runner, hooks | 6 | 0 |
| D — Goals UI | 7 | 0 |
| E — Export/import, E2E, perf, docs | 4 | 0 |

## Phase A — Schemas, metric catalog, exposures
Goal: every metric in the catalog computes correctly from live data and every rule shape validates · Exit criteria: domain unit tests green for schemas and each metric definition; lint layer rules clean; no Dexie version change.
- [ ] 009-A1 — Goal schema fields and invariants
  - Files: `src/domain/schemas/goal.ts`, `src/domain/schemas/goal.test.ts`, `src/test/factories/goal.ts`
  - Do: verify/complete `declinedAt?`, `evidenceReviewedAt?`, `endedBy? window|user`, `archivedAt?` (in v1 baseline, else note importer step); `EvidenceEntity` enum; `evidenceIds` ≤ 200; `title` 1–120; `startDate` range `[surgeryDate ?? today−365, today+365]` (validated in service with clock); `endDate ≥ startDate`; refinement `metAt` present ⇔ `status='met'` (inv. 7).
  - Tests: unit — each field bound; inv. 7 both directions; v1 golden export still imports.
  - Satisfies: AC6.5, AC1.4
- [ ] 009-A2 — `GoalRule` refinements and metric-aware validation
  - Files: `src/domain/goals/schemas.ts`, `src/domain/goals/schemas.test.ts`
  - Do: `1 ≤ requiredDays ≤ windowDays ≤ 31`; `every_day.days` 1–365 or absent only with `endDate`; `streak.days` 1–365; `count.target` int 1–50; `target > 0` for gte/gt; kind ↔ metric kind (`count`⇔period, `reach`⇔point, others⇔daily); `diet.stageOrder` ⇒ `gte` and target 1–7; `params` parsed by the metric's `paramsSchema`; unknown `metricId` rejected for create/edit (import path preserves — see C4/E1).
  - Tests: unit table of valid/invalid rules incl. every bullet; symptomGroup+symptomCode together rejected.
  - Satisfies: AC1.4, AC1.5, AC2.2, AC4.1
- [ ] 009-A3 — Metric registry and meals/fluids/nutrition metrics
  - Files: `src/domain/metrics/registry.ts`, `src/domain/metrics/types.ts`, `src/domain/metrics/definitions/{meals,fluids,nutrition}.ts`, tests beside
  - Do: `MetricDefinition` per spec (unit, kind incl. `period`, missingData, `monotoneWithinDay`, `goalSelectable`, `paramsSchema`, compute fns, `evidence`); `meals.count` (drinks excluded, ≥ 1 eaten item, zero_if_observed), `fluids.ml` (override wins, `percentEaten`, partial on non-volume units), `nutrition.proteinG/fiberG` (partial / null rules, unknown policy).
  - Tests: unit per definition — percentEaten 0, drink-only meals, override, partial flags, null when no values, evidence refs.
  - Satisfies: AC1.1, AC1.3, AC5.1
- [ ] 009-A4 — Exercise, reactions, check-in, sleep, bowel, ostomy, body, diet metrics
  - Files: `src/domain/metrics/definitions/{exercise,reactions,checkin,sleep,bowel,ostomy,body,diet}.ts`, tests beside
  - Do: `exercise.minutes {activity?}` (zero), `exercise.steps` (unknown, null when none); `reactions.maxSeverity {symptomGroup?}|{symptomCode?}` (zero_if_observed); trends-only check-in/sleep/bowel/ostomy metrics (`goalSelectable:false`); `body.weight` point (latest ≤ date, kg, 0.1 precision) + daily view; `diet.stageOrder` point via `stage-at.ts` (null before first entry). Set `moduleId` on each.
  - Tests: unit — activity filter, steps null vs value, scope by group/code/custom, weight unit conversion and latest lookup, stage order at instant incl. before first entry.
  - Satisfies: AC1.1, AC2.1, AC2.2, AC4.1, AC4.1a, AC4.2, AC4.3
- [ ] 009-A5 — Logged-day rule in aggregates
  - Files: `src/domain/aggregates/daily-aggregates.ts`, `src/domain/aggregates/logged-day.test.ts`
  - Do: `isLogged` per `localDate` = ≥ 1 live meal/drink, reaction, `DailyHealth` row or exercise session; stage changes, goals, alerts, settings never make a day logged; `zero_if_observed` resolution uses it.
  - Tests: unit — each entry type alone makes a day logged; stage-change-only day not logged; deleted rows ignored.
  - Satisfies: AC2.3
- [ ] 009-A6 — `food.cleanExposures` ("in a row") over shared exposures
  - Files: `src/domain/correlation/exposures.ts` (reuse from 004; add/confirm `exposuresForFood`, `isFollowedBy`), `src/domain/metrics/definitions/food.ts`, tests beside
  - Do: exposures = live meals containing `foodId` [and `preparation`], one per meal, ordered `eatenAt` asc (tie meal `id`); reset = live reaction `severity ≥ threshold` whose `mealIds` contains the meal (immediate, even in open window); clean = window closed (`eatenAt + W ≤ now`, W = `onsetWindowMin ?? settings.reactionWindowMinutes`, instant math); else pending. Return `value` (run after last reset), `pending`, `resets`, `bestRun`, `lastReset`.
  - Tests: unit — linked-only resets; not-food-related / below threshold / linked to other meal / unlinked-in-window never reset; late-logged reaction resets at its eating's position; tie order; pending neither adds nor resets; reset inside open window; preparation filter; DST window; deleted meal/reaction ignored.
  - Satisfies: AC3.1, AC3.3, AC3.4, AC3.5

## Phase B — Evaluator, transitions, copy
Goal: `evaluateGoal` and `transitions` are deterministic and cover every rule in Behavior · Exit criteria: `evaluate.test.ts`, `transitions.test.ts`, `describe.test.ts` green with fixed clock and synthetic zones; all nine D13 examples creatable and evaluated.
- [ ] 009-B1 — Evaluator core: periods, day closure, `days_meeting`, `every_day`
  - Files: `src/domain/goals/evaluate.ts`, `src/domain/goals/evaluate.test.ts`
  - Do: period `P = [startDate, min(endDate ?? ∞, today)]`; closed vs open day; open day satisfies only if monotone + gte/gt + already true; partial values only for gte/gt; unknown days non-satisfying (`days_meeting`) / run-breaking (`every_day`); spans may extend past today; evidence = contributing entries; `evidenceKey` = stable hash of sorted refs; result shape incl. `progress`.
  - Tests: unit — 4→5 qualifying days with open today; lt never satisfied by open day; partial fluids; span at period end; every_day with `days` and with `endDate` only.
  - Satisfies: AC1.2, AC1.3, AC5.1, AC11.2
- [ ] 009-B2 — Evaluator: `streak` (logged days) and `count`
  - Files: `src/domain/goals/evaluate.ts`, `src/domain/goals/evaluate-streak-count.test.ts`
  - Do: streak over logged days only (unlogged and unknown-value logged days skipped, counted in `skippedDays`); logged failing day resets to 0 from next logged day; today never counted for `lt` until closed; evidence = `DailyHealth` row else ≤ 3 refs/day. Count: `computePeriod(P).value ≥ target`, `pendingCount`, reset metadata; evidence = clean exposures of current run ("1st/2nd/3rd in a row").
  - Tests: unit — AC2.3 Oct 1–20 fixture (Oct 5/9/12 skipped → met Oct 17, skipped 3); reset date; AC3.3 E1–E3 and E2-reset fixtures; pending label count.
  - Satisfies: AC2.1, AC2.3, AC3.3, AC3.5, AC3.6, AC11.2
- [ ] 009-B3 — Evaluator: `reach` and already-met detection
  - Files: `src/domain/goals/evaluate.ts`, `src/domain/goals/evaluate-reach.test.ts`
  - Do: weight — any instant in `[start of startDate, min(end of endDate, now)]` satisfying (0.1 kg); stage — stage open at `min(end of endDate, now)` has order ≥ target (jump past counts; earlier stage not); evidence = first satisfying `DailyHealth` or open `DietStageEntry`; same evaluator used by builder review to show "already looks met".
  - Tests: unit — Pureed→Low-residue/Regular met; Pureed not; regression to Pureed not met; weight 60 kg reached before startDate not counted; already-met at creation.
  - Satisfies: AC4.1, AC4.1a, AC4.2, AC4.4, AC6.1
- [ ] 009-B4 — Decline ("Not yet") suppression
  - Files: `src/domain/goals/evaluate.ts`, `src/domain/goals/decline.test.ts`
  - Do: with `declinedAt`, require evidence after it per kind (span end / run last day > date(declinedAt); count run has a clean exposure with `eatenAt > declinedAt`; reach point after `declinedAt`); otherwise conditionMet=false with normal progress.
  - Tests: unit per kind — same evidence suppressed; new qualifying entry re-prompts.
  - Satisfies: AC6.4
- [ ] 009-B5 — Transitions table
  - Files: `src/domain/goals/transitions.ts`, `src/domain/goals/transitions.test.ts`
  - Do: implement every row of the spec table (runner: active⇄pending, active→missed with `endedBy:'window'` only when all needed days/windows closed and nothing pending; user: confirm, decline, end, pause, resume, unmark, try again); `met` never changed by runner; pending stays pending past `endDate`; paused/missed/archived/deleted not evaluated.
  - Tests: unit — table-driven over all rows; met immutability; pending at endDate; missed only when nothing pending; pending→active on reset (count) and stage regression.
  - Satisfies: AC3.6, AC4.1a, AC5.2, AC6.5, AC9.3, AC9.6
- [ ] 009-B6 — Review sentences, progress labels, strings, D13 examples
  - Files: `src/domain/goals/describe.ts`, `src/features/goals/strings.ts`, `src/domain/goals/describe.test.ts`, `src/features/goals/strings.test.ts`
  - Do: sentence + progress label keys/params for every kind (exact AC copy: "Walk at least 20 minutes on 5 of every 7 days, starting <date>.", streak "logged days", reintroduction "in a row", reset notice, reach "Now: … · Goal: … or later", weight latest); builder helper texts; "Ended" copy; D13 example table → exact `GoalRule` and sentence.
  - Tests: unit — exact strings; all nine D13 rows; copy lint (no "failed", "missed", "streak broken", "!"; reintroduction strings contain "in a row"; streak progress contains "logged days").
  - Satisfies: AC1.2, AC2.1, AC2.3, AC3.1, AC3.6, AC4.1, AC9.3, AC11.2

## Phase C — Repository, services, runner, hooks
Goal: goals persist, evaluate automatically from events and reconcile, and user actions follow the transitions · Exit criteria: service and runner tests green on fake-indexeddb with fixed clock and stub bus; no writes when nothing changed.
- [ ] 009-C1 — `GoalsRepository`
  - Files: `src/repositories/types.ts`, `src/repositories/dexie/goals-repo.ts`, `src/repositories/dexie/goals-repo.test.ts`
  - Do: `listByStatus(statuses)` on `status` index, archived/deleted filtered in memory; base repository stamping + change rows; soft delete/restore.
  - Tests: integration — status query, archived excluded by default, change rows, restore.
  - Satisfies: AC9.5, AC11.1
- [ ] 009-C2 — `GoalService` lifecycle actions
  - Files: `src/application/services/goal-service.ts`, `src/application/services/goal-service.test.ts`, `src/app/services.ts`
  - Do: `create` (validate rule + startDate range; status active; then runner for that goal), `update` (rule/dates only when active|pending|paused; title/notes always; re-evaluate), `decline`, `pause`, `resume` (re-evaluate immediately), `end` (missed, `endedBy:'user'`, `endDate=today` if absent), `archive(on)`, `remove`/`restore`; met goals reject rule/date/type edits.
  - Tests: service — each action's writes per transitions; met read-only fields; resume → pending or missed; pending edit that breaks → active.
  - Satisfies: AC1.2, AC6.4, AC8.4, AC9.1, AC9.2, AC9.4, AC9.5
- [ ] 009-C3 — Confirm, unmark, acknowledge
  - Files: `src/application/services/goal-service.ts`, `src/application/services/goal-confirm.test.ts`
  - Do: `confirm(id, evidenceKey)` re-evaluates synchronously; still met → `status='met'`, `metAt=now`, `evidenceIds` = shown refs; else `{ok:false, reason:'no_longer_met'}` with no write; `unmarkMet` clears `metAt`, `evidenceIds`, `evidenceReviewedAt` → active → runner; `acknowledgeEvidenceChange` sets `evidenceReviewedAt`.
  - Tests: service — success fields; race (entry deleted between open and confirm) → no write; unmark → re-evaluated; acknowledge.
  - Satisfies: AC6.2, AC6.3, AC6.5, AC8.2, AC8.3
- [ ] 009-C4 — `GoalRunner`
  - Files: `src/application/goals/goal-runner.ts`, `src/application/goals/goal-runner.test.ts`
  - Do: load evaluable goals (active/pending, module enabled, metric registered, not archived/deleted); union date range; ranged repository loads; build aggregates once; `evaluateGoal` → `transitions`; write only changed goals (`status`, `statusChangedAt`, `lastEvaluatedAt`, `lastProgress` only when changed) in one tx; skip module-off goals (derived paused) and unknown metrics.
  - Tests: service — 5th walk → pending with `lastProgress {5,5}`; no write when unchanged; met/missed/paused/archived/deleted untouched; module off skipped; unknown metric kept, never evaluated; window end → missed; already-met goal → pending.
  - Satisfies: AC4.4, AC5.1, AC5.5, AC9.3, AC10.1, AC10.2
- [ ] 009-C5 — Event handlers, reconcile, `goals` module
  - Files: `src/application/goals/goal-handlers.ts`, `src/application/reconcile.ts`, `src/app/modules.ts`, `src/features/goals/index.ts`, tests beside
  - Do: module `goals` (`VITE_FLAG_GOALS`, `defaultEnabled:()=>true`, `dependsOn`, `progressSegments`, `todayContributions`); handlers per trigger table (meal/reaction/dailyHealth/exercise with event date and `localDate−1` for reintroduction; `dietStage.changed`; `settings.updated` incl. module changes → all; `profile.updated`; `import.completed`); 500 ms debounce, coalesced dates; reconcile on `app.started`, `app.resumed`, `day.rolledOver`, `network.online`; Today-mount check if `lastEvaluatedAt` > 15 min.
  - Tests: service (stub bus, fake timers) — save → pending within 1 s; delete qualifying walk → active; lost event recovered by reconcile to same status; module re-enable re-evaluates within 1 s; window change on `settings.updated`.
  - Satisfies: AC4.4, AC5.1, AC5.2, AC5.3, AC10.1
  - Note: (from spec 003 review SF-2, user decision 2026-10-25) also register a handler for `dietStage.cleared` (no payload; an Undo emptied the stage history) that re-evaluates goals using `diet.stageOrder`, like `dietStage.changed`.
- [ ] 009-C6 — Read hooks: list grouping, progress, evidence state
  - Files: `src/features/goals/hooks/{useGoalsList,useGoalProgress,useGoalEvidence,useGoalEvidenceState}.ts`, tests beside
  - Do: `useLiveQuery` reads; grouping Ready to confirm · Active · Met · Paused/Ended · Archived; derived "Paused · <Module> is turned off" and "Unavailable"; evidence rows (date + summary, "Entry no longer available" for missing); needs-review = any evidence `updatedAt > max(metAt, evidenceReviewedAt)` or soft-deleted.
  - Tests: hook — grouping order; derived labels; needs-review on edit and delete, cleared after acknowledge.
  - Satisfies: AC8.1, AC10.1, AC10.2, AC11.1

## Phase D — Goals UI
Goal: UX §6.14, F11, F12 and Today v2 additions implemented · Exit criteria: RTL tests green (query by role/label); bars `aria-hidden`; neutral copy only.
- [ ] 009-D1 — Goals list `/progress/goals`
  - Files: `src/features/goals/components/GoalsListScreen.tsx`, `GoalRow.tsx`, tests beside
  - Do: Progress "Goals" segment; groups with collapsed Paused/Ended and Archived; text progress label + decorative bar; reset notice with date; derived Paused/Unavailable rows (Unavailable: only Archive/Delete); empty state; "+ New goal".
  - Tests: RTL — group order and collapse; labels per kind; module-off row; unavailable actions; empty copy.
  - Satisfies: AC3.6, AC10.1, AC10.2, AC11.1, AC11.2
- [ ] 009-D2 — Builder step 1 and habit template
  - Files: `src/features/goals/components/builder/{GoalTypeStep,HabitFields,TargetInput}.tsx`, `src/features/goals/hooks/useGoalDraft.ts`, tests beside
  - Do: `/progress/goals/new`; metric chips from registry (`goalSelectable` + enabled module); at least/at most; target in display unit → canonical via `domain/units/convert.ts`; Every day (days or end date) / On some days (n of m); start/end dates; inline reasons and disabled Review per A2.
  - Tests: RTL — chip set with/without exercise module; Walk 5 of 7 rule; Fluids 1.5 L → 1500 ml; invalid inputs disable Review with reason.
  - Satisfies: AC1.1, AC1.2, AC1.3, AC1.4, AC1.5
- [ ] 009-D3 — Streak and reintroduction templates
  - Files: `src/features/goals/components/builder/{StreakFields,ReintroductionFields}.tsx`, tests beside
  - Do: scope Any / group / one symptom (incl. custom) → params; threshold (default 5) and logged days (default 14) with helper; food search incl. "+ Add as new food" via `FoodService.resolveOrCreate`; times in a row (3) and threshold (5) with helper and waiting-window text from the setting.
  - Tests: RTL — params per scope (never both); helpers present; new food created via service; reintroduction rule exact.
  - Satisfies: AC2.1, AC2.2, AC2.3, AC3.1, AC3.2
- [ ] 009-D4 — Milestone template, review/save, edit route, Try again
  - Files: `src/features/goals/components/builder/{MilestoneFields,ReviewStep}.tsx`, `src/features/goals/routes.tsx`, tests beside
  - Do: stage picker "Reach <stage> or a later stage" (gte, no comparator) + care-team note; weight (kg/lb input → kg 0.1); steps in a day (days_meeting 1/1); review sentence + "already looks met" via evaluator; Save → `create`; `/progress/goals/:goalId/edit` prefilled step 2 → `update`; "Try again" opens builder prefilled from an ended/met goal.
  - Tests: RTL — stage/weight/steps rules exact; already-met message; edit saves and re-evaluates; Try again prefill creates a new goal, old unchanged.
  - Satisfies: AC4.1, AC4.2, AC4.3, AC4.4, AC8.4, AC9.1
- [ ] 009-D5 — Goal detail and actions
  - Files: `src/features/goals/components/GoalDetailScreen.tsx`, `NeedsReviewNote.tsx`, tests beside
  - Do: sentence, status, progress label, evidence/current-window entries; actions by status: Edit, Pause/Resume, End goal, Archive/Unarchive, Delete (+Undo snackbar), Try again, Review (Keep as met / Mark as not met with confirm sheet); met: title/notes editable only; "Ended — This goal's time window ended." with [Try again] [Archive].
  - Tests: RTL — actions per status; needs-review note neutral (no color/badge); Keep clears; Mark as not met confirm → active; delete + Undo; ended copy.
  - Satisfies: AC3.6, AC8.1, AC8.2, AC8.3, AC8.4, AC9.2, AC9.3, AC9.4, AC9.5
- [ ] 009-D6 — Confirm screen and reintroduction follow-up
  - Files: `src/features/goals/components/{ConfirmGoalScreen,ToleranceFollowUpSheet}.tsx`, tests beside
  - Do: `/progress/goals/:goalId/confirm` — sentence, evidence list (tappable to entries), skipped-day note; "Yes, mark as met" → `confirm` → "Marked as met on <date>." (no animation) or "Your entries changed and this no longer looks met." + Back; "Not yet" → `decline`; for reintroduction, sheet "Would you like to set <food>'s status?" with four chips (current marked) + "Not now"; chip → `FoodService.setTolerance` + Undo snackbar.
  - Tests: RTL — evidence rows and links; skipped note; success copy; race copy; Not yet; setTolerance called only on tap, Not now no-op, Undo restores.
  - Satisfies: AC2.3, AC6.1, AC6.2, AC6.3, AC6.4, AC7.1, AC7.2
- [ ] 009-D7 — Today: Ready-to-confirm card and goals strip
  - Files: `src/features/goals/components/{TodayGoalCard,TodayGoalsStrip}.tsx`, tests beside
  - Do: card under the check-in card for each pending goal ("Looks like you met <title>. Confirm?" [Review]); strip "<n> active · <first active goal label> ▸" only when ≥ 1 active; Today-mount runner check (C5).
  - Tests: RTL — card appears on pending and disappears on revert; strip hidden with 0 active.
  - Satisfies: AC5.1, AC5.2, AC11.3

## Phase E — Export/import, E2E, perf, docs
Goal: goals survive export/import, the main flow works end to end, budgets hold · Exit criteria: golden export tests, E2E (incl. offline), perf smoke ×3 green; docs updated.
- [ ] 009-E1 — Export/import of goals
  - Files: `src/application/transfer/csv/goals.ts`, `src/application/transfer/goals-transfer.test.ts`, `src/test/fixtures/export/`
  - Do: `goals.csv` columns exactly as spec; JSON round-trip with new fields and tombstones; import keeps unknown `metricId` (strict validation still passes for known shape) and runner never evaluates it; dangling `evidenceIds` kept and rendered "Entry no longer available"; `import.completed` → re-evaluate all; spec 007 food remap rewrites `rule.params.foodId`.
  - Tests: integration (007 harness) — round-trip deep-equal; CSV header/rows; unknown metric preserved; dangling evidence.
  - Satisfies: AC10.2
- [ ] 009-E2 — Playwright goal flow
  - Files: `e2e/goals.spec.ts`
  - Do: 390×844: create walk goal (5 of 7) → log 5 backdated walks → Today "Ready to confirm" → Review → Yes → "Met"; offline run; route guard on non-app requests.
  - Tests: E2E.
  - Satisfies: AC5.1, AC6.2
- [ ] 009-E3 — Performance smoke
  - Files: `src/test/perf/goals.perf.test.ts`
  - Do: 20 goals (mix of all kinds) on the two-year dataset; full runner evaluation < 100 ms (×3 in CI).
  - Tests: perf.
  - Satisfies: AC5.4
- [ ] 009-E4 — Documentation
  - Files: `docs/platform/DATA_MODEL.md`, `docs/platform/ARCHITECTURE.md`, `docs/platform/EXPORT_FORMAT.md`, `docs/ux/000-app-ui.md`, `docs/USER_GUIDE.md`, `docs/ROADMAP.md`
  - Do: Goal fields, `EvidenceEntity`, Goal↔DietStageEntry ER edge; ARCH §8 `MetricDefinition` (period, `goalSelectable`, `DayValue`) and `reactions.maxSeverity` `symptomCode`; `goals.csv`; UX route `/edit`; user guide goals section (neutral wording); roadmap.
  - Tests: n/a (doc review).
  - Satisfies: — (Definition of Done)

## AC coverage
| AC | Task(s) |
|---|---|
| AC1.1 | 009-A3, 009-A4, 009-D2 |
| AC1.2 | 009-B1, 009-B6, 009-C2, 009-D2 |
| AC1.3 | 009-A3, 009-B1, 009-D2 |
| AC1.4 | 009-A1, 009-A2, 009-D2 |
| AC1.5 | 009-A2, 009-D2 |
| AC2.1 | 009-A4, 009-B2, 009-B6, 009-D3 |
| AC2.2 | 009-A2, 009-A4, 009-D3 |
| AC2.3 | 009-A5, 009-B2, 009-B6, 009-D3, 009-D6 |
| AC3.1 | 009-A6, 009-B6, 009-D3 |
| AC3.2 | 009-D3 |
| AC3.3 | 009-A6, 009-B2 |
| AC3.4 | 009-A6 |
| AC3.5 | 009-A6, 009-B2 |
| AC3.6 | 009-B2, 009-B5, 009-B6, 009-D1, 009-D5 |
| AC4.1 | 009-A2, 009-A4, 009-B3, 009-B6, 009-D4 |
| AC4.1a | 009-A4, 009-B3, 009-B5 |
| AC4.2 | 009-A4, 009-B3, 009-D4 |
| AC4.3 | 009-A4, 009-D4 |
| AC4.4 | 009-B3, 009-C4, 009-C5, 009-D4 |
| AC5.1 | 009-A3, 009-B1, 009-C4, 009-C5, 009-D7, 009-E2 |
| AC5.2 | 009-B5, 009-C5, 009-D7 |
| AC5.3 | 009-C5 |
| AC5.4 | 009-E3 |
| AC5.5 | 009-C4 |
| AC6.1 | 009-B3, 009-D6 |
| AC6.2 | 009-C3, 009-D6, 009-E2 |
| AC6.3 | 009-C3, 009-D6 |
| AC6.4 | 009-B4, 009-C2, 009-D6 |
| AC6.5 | 009-A1, 009-B5, 009-C3 |
| AC7.1 | 009-D6 |
| AC7.2 | 009-D6 |
| AC8.1 | 009-C6, 009-D5 |
| AC8.2 | 009-C3, 009-D5 |
| AC8.3 | 009-C3, 009-D5 |
| AC8.4 | 009-C2, 009-D4, 009-D5 |
| AC9.1 | 009-C2, 009-D4 |
| AC9.2 | 009-C2, 009-D5 |
| AC9.3 | 009-B5, 009-B6, 009-C4, 009-D5 |
| AC9.4 | 009-C2, 009-D5 |
| AC9.5 | 009-C1, 009-C2, 009-D5 |
| AC9.6 | 009-B5 |
| AC10.1 | 009-C4, 009-C5, 009-C6, 009-D1 |
| AC10.2 | 009-C4, 009-C6, 009-D1, 009-E1 |
| AC11.1 | 009-C1, 009-C6, 009-D1 |
| AC11.2 | 009-B1, 009-B2, 009-B6, 009-D1 |
| AC11.3 | 009-D7 |

## Risks & mitigations
- **Evaluator correctness (high):** many interacting rules (open day, partial, unknown, logged days, decline, in-a-row resets). Mitigation: pure domain, table-driven tests per Behavior row, fixtures copied from the AC examples, synthetic-zone DST tests; runner convergence test (event vs reconcile give the same status).
- **Spec gap — rolling vs calendar weeks:** UX §6.14/§6.2 show "This week: 4 of 7 days"; spec AC11.2 uses rolling "Last 7 days" (OQ-5 proposed rolling). Plan follows the spec.
- **Spec gap — weight comparators:** UX F11 offers weight "at/above/below"; AC4.2 shows only `gte`. Builder offers "at least / at most" (allowed by `Comparator`), no `eq`; confirm with UX owner.
- **Spec gap — `/edit` route** not in UX §4.2 (OQ-8 proposed add); implemented per spec.
- **Proposed-only items:** OQ-7 (nutrition "at most" counts only fully-valued days) implemented as written.
- **Shared exposures module:** 009 assumes `domain/correlation/exposures.ts` from 004 (v1 food evidence). If absent or diverging from ADR-0009 rev 3, 009-A6 creates it once and 010 extends it — no second implementation.
- **Write churn / flapping:** runner writes only changed fields; `met` never auto-reverts; 500 ms debounce.
- **Performance:** one aggregate build per run; ranged loads; perf smoke (009-E3) catches regressions.
- **Cross-spec:** 008 AC7.3/7.4 rely on 009-C4/C5; coordinate with 008-D4.

## Rollback / data safety
- No Dexie bump, no index change; new Goal fields optional; `exportVersion` stays 1. Reverting or `VITE_FLAG_GOALS=false` hides goals; stored goals remain and stay exported.
- Runner only changes `status/statusChangedAt/lastEvaluatedAt/lastProgress` of active/pending goals; `met` is user-only; delete is soft with Undo.
- Unknown metrics and dangling evidence are preserved, never dropped.
- `FoodService.setTolerance` only on explicit tap; Undo available.
- Touches `domain/aggregates`, `domain/correlation`, `reconcile.ts`: run `regression-impact-analyzer` (v1 Today tiles, food evidence).

## Verification
- `npm run lint && npm run typecheck && npm test`
- `npm run test:e2e` (goal flow + offline run, network guard)
- `npm run build && npm run preview`; on a phone (installed PWA): create each of the four goal types; log entries until a goal shows "Ready to confirm" on Today; confirm and decline; delete a qualifying entry before confirming (goal returns to Active); confirm a reintroduction goal and use/skip the status sheet; turn Exercise off (walk goal shows Paused) and on; close the app, change data via import, reopen (reconcile); airplane mode throughout.

## Done checklist
- [ ] All spec 009 acceptance criteria met and checked off in the spec
- [ ] Tests per `testing.md` pass (domain unit, repository integration, service/runner, RTL, export round-trip, E2E incl. offline, perf smoke); `npm run lint` and `npm run typecheck` clean
- [ ] `code-reviewer` run with no open blocking findings
- [ ] `regression-impact-analyzer` run (touches `domain/` metrics, aggregates, correlation, reconcile)
- [ ] Docs updated (USER_GUIDE goals; DATA_MODEL, ARCHITECTURE §8, EXPORT_FORMAT, UX route)
- [ ] Roadmap status updated
