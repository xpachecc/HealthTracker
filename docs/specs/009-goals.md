# 009 — Goals: four types, metric registry, evaluator, confirm flow
Status: Draft   ·   Milestone: v2   ·   Updated: 2026-10-24

Sources (binding): grill-notes D4, D7, D13, D15 · `docs/ux/000-app-ui.md` F11, F12, §6.2 (v2 additions), §6.14,
§9 · DATA_MODEL §3.11, §5 inv. 7 · ARCHITECTURE §5, §7, §8, §9, §14 · ADR-0002, ADR-0004, ADR-0008, ADR-0009,
ADR-0010. Related specs: 001 scaffold (registry), 003 stages, 004 meals/foods (aggregates, `FoodService.setTolerance`),
005 reactions, 006 check-in, 007 export, 008 exercise, 010 reports (reuses the metric catalog for trends).

## Problem
The user wants concrete recovery goals ("walk 20 minutes on 5 of 7 days", "eat scrambled eggs 3 times in a row
without a bad reaction") and wants the app to notice when the logged data shows a goal was reached (D13). Goals must be
measurable by construction (no free-text goals — data-model rule), evaluated automatically and deterministically,
and never declared met without the user's confirmation. The tone must stay calm: no streak-loss drama, no "failed".

## Goals / Non-goals
**Goals**
- Four goal types (UX categories): `habit_target`, `symptom_free_streak`, `food_reintroduction`, `milestone`.
- Every goal = `GoalRule` (closed union: `days_meeting | every_day | streak | count | reach`) over a registered
  `metricId` (ADR-0004). This spec finalizes the **metric catalog** (also used by 010 trends).
- Event-driven + reconcile-driven evaluation; `active → pending_confirmation` automatically; `→ met` only by user
  confirmation with captured `evidenceIds`.
- Defined behavior for missing days, today's partial day, edits before and after confirmation, decline ("Not yet"),
  pause/resume, end, archive, delete, module off, unknown metric.
- Confirmed reintroduction goal offers to set the food's tolerance status (never auto-set — D4).

**Non-goals**
- Free-text goals, user-defined formulas, goal recommendations or suggested targets (privacy: no advice).
- Reminders or notifications about goals (D15). No badges/confetti/streak-loss copy (UX §9).
- Medication, nutrition-database, or imported-steps metrics (future modules register their own metrics).

## User stories & acceptance criteria

### S1 — Create a habit/target goal
- [ ] AC1.1: Given the `goals` module is enabled, When I open `/progress/goals/new` and choose "Build a habit", Then
  the metric chips shown are exactly those with `goalSelectable` and enabled modules among: Walk min, Exercise min,
  Fluids, Meals/day, Protein g, Fiber g, Steps (UX §6.14).
- [ ] AC1.2: Given Walk min, "at least", 20, "On some days" 5 of 7, start today, no end, When I tap Review, Then the
  sentence reads "Walk at least 20 minutes on 5 of every 7 days, starting <date>." and Save stores
  `{type:'habit_target', rule:{kind:'days_meeting', metricId:'exercise.minutes', params:{activity:'walk'},
  comparator:'gte', target:20, requiredDays:5, windowDays:7}, status:'active', evidenceIds:[]}`.
- [ ] AC1.3: Given Fluids, at least 1.5 L, "Every day" for 7 days, Then stored rule is
  `{kind:'every_day', metricId:'fluids.ml', params:{}, comparator:'gte', target:1500, days:7}` (target always stored
  in the metric's canonical unit; entered in the user's display unit and converted by `domain/units/convert.ts`).
- [ ] AC1.4: Given `requiredDays > windowDays`, `windowDays > 31`, `target ≤ 0` for gte/gt, or "Every day" with
  neither `days` nor an end date, Then Review is disabled with an inline reason and nothing is saved.
- [ ] AC1.5: Given any goal draft, Then `params` are validated by the metric's `paramsSchema`; an unknown `metricId`
  cannot be saved.

### S2 — Create a symptom-free streak goal
- [ ] AC2.1: Given "Symptom-free stretch" with scope "Any symptom", threshold 5, days 14 (defaults), Then stored rule is
  `{kind:'streak', metricId:'reactions.maxSeverity', params:{}, comparator:'lt', target:5, days:14}` and the
  sentence reads "No symptom at strength 5 or more for 14 logged days".
- [ ] AC2.2: Given scope "a group" (e.g. Lower GI) or "one symptom" (e.g. `lower_gi.bloating` or `custom:<id>`), Then
  `params` is `{symptomGroup:'lower_gi'}` or `{symptomCode:'lower_gi.bloating'}` (never both).
- [ ] AC2.3 (D17): Given a 14-day streak goal and closed days Oct 1–20 where Oct 5, 9 and 12 have no live meal/drink,
  reaction, check-in row or exercise session and no other day has a symptom at 5+, Then those 3 days are skipped
  (neither counted nor breaking), the progress reads "14 of 14 logged days without a symptom at 5+" on Oct 17, and
  the confirm screen says "3 days with nothing logged were skipped."; Given a logged day with a symptom at 5+ (in
  scope), Then the count restarts at 0 from the next logged day. The builder shows the helper "Only days you log
  something count. Days with nothing logged are skipped."

### S3 — Create a food reintroduction goal
- [ ] AC3.1: Given "Reintroduce a food", food Scrambled eggs, times 3, threshold 5 (defaults 3 and 5), Then stored rule
  is `{kind:'count', metricId:'food.cleanExposures', params:{foodId:<id>, severityThreshold:5}, target:3}`; the
  onset window is `settings.reactionWindowMinutes` at evaluation time unless `params.onsetWindowMin` is set. The
  review sentence reads "Eat scrambled eggs 3 times in a row without a symptom at 5 or more." and the builder shows
  "A symptom at 5 or more that you link to a meal with it restarts the count at 0." Each eating counts once its 6 h
  waiting window has passed (window value from the setting).
- [ ] AC3.2: Given a food search, Then any live Food can be chosen, including "+ Add as new food" (via
  `FoodService.resolveOrCreate`, spec 004).
- [ ] AC3.3 (D17, in a row): Given eatings of the food E1 < E2 < E3 (by `eatenAt`) whose windows have closed with no
  qualifying reaction, Then progress is "3 of 3 in a row" and the goal moves to `pending_confirmation`; Given instead a
  reaction with severity ≥ threshold linked to E2, Then the run after E3 is 1 ("1 of 3 in a row") — the reset applies
  at E2's position in `eatenAt` order even if the reaction was logged after E3.
- [ ] AC3.4 (D18): Given a qualifying reaction, Then it resets the run **only** for foods in the meals listed in its
  `mealIds`; Given a reaction with `notFoodRelated = true`, a reaction below the threshold, or a reaction linked only to
  other meals (even if logged inside this eating's window), Then it never resets — there is no timing-only
  attribution.
- [ ] AC3.5: Given an eating whose window is still open and no qualifying reaction yet, Then it neither adds nor
  resets and the label adds "· 1 waiting (6 h window)"; Given a qualifying reaction arrives inside the open window,
  Then the reset applies immediately.
- [ ] AC3.6: Given a reset, Then the goal card and detail show "A reaction after scrambled eggs reset this to 0 of 3
  in a row." with the reset date (`meta`), until the next clean eating; a pending goal whose run is reset before
  confirmation returns to `active`.

### S4 — Create a milestone goal
- [ ] AC4.1: Given "Reach a diet stage" Soft foods, Then stored rule is
  `{kind:'reach', metricId:'diet.stageOrder', params:{}, comparator:'gte', target:5}` (`target` = the stage's
  `DietStage.order`; comparator is always `gte` — there is no "exactly this stage" option, D17), the sentence reads
  "Reach Soft foods or a later stage.", and the review shows "Your care team decides stage changes — this goal just
  tracks it."
- [ ] AC4.1a (D17): Given the goal targets Soft foods (order 5) and the current stage moves from Pureed (4) directly to
  Low-residue (6) or Regular (7), Then the goal moves to `pending_confirmation` (jumping past counts); Given the
  current stage is Pureed (4), Then it does not; Given a pending goal and the stage moves back to Pureed (4) before I
  confirm, Then it returns to `active` (not met) (D18).
- [ ] AC4.2: Given "Weight" at least 60 kg (or 132.3 lb entered in lb), Then rule is
  `{kind:'reach', metricId:'body.weight', params:{}, comparator:'gte', target:60}` (kg, 0.1 precision).
- [ ] AC4.3: Given "Steps in a day" ≥ 3000, Then rule is
  `{kind:'days_meeting', metricId:'exercise.steps', params:{}, comparator:'gte', target:3000, requiredDays:1, windowDays:1}`.
- [ ] AC4.4: Given the condition is already true at creation (e.g. already on Soft foods), Then the review shows
  "This already looks met based on your entries." and saving creates the goal, which the runner moves to
  `pending_confirmation` within 1 s.

### S5 — Automatic evaluation
- [ ] AC5.1: Given an active walk goal (5 of 7) with 4 qualifying days, When I save a 25-min walk today, Then within 1 s
  (500 ms debounce + evaluation) the goal's `status` becomes `pending_confirmation`, `statusChangedAt` is set,
  `lastProgress={current:5,target:5}`, and Today shows the "Ready to confirm" card under the check-in card.
- [ ] AC5.2: Given a pending goal, When I delete the walk that made it qualify (before confirming), Then status returns
  to `active` and the Today card disappears.
- [ ] AC5.3: Given the app was closed when an entry changed (event lost), When the app starts, the date rolls over, or
  the network comes online, Then reconcile re-evaluates all active/pending goals and converges to the same status.
- [ ] AC5.4: Given evaluation of all active goals on the reference dataset (20 goals, 2 years), Then it completes in
  < 100 ms (×3 in CI).
- [ ] AC5.5: Given an evaluation run, Then `lastEvaluatedAt` and `lastProgress` are updated only when changed (no
  write churn), and no write occurs for `met`, `missed`, `paused`, archived, or deleted goals.

### S6 — Confirm or decline ("Looks like you met this — confirm?")
- [ ] AC6.1: Given a pending goal, When I open `/progress/goals/:goalId/confirm`, Then I see the rule sentence and the
  evidence list (date + entry summary, each tappable to its entry) for the qualifying window, plus any skipped-day
  note (e.g. "3 days without entries were skipped").
- [ ] AC6.2: When I tap "Yes, mark as met", Then the service re-evaluates synchronously; if still met it sets
  `status='met'`, `metAt=now`, `evidenceIds` = the evidence refs shown (same `evidenceKey`), and shows "Marked as met
  on <date>." with no animation.
- [ ] AC6.3: Given entries changed between opening and confirming so the condition no longer holds, Then nothing is
  written, and the screen shows "Your entries changed and this no longer looks met." with a Back action.
- [ ] AC6.4: When I tap "Not yet", Then `status='active'`, `declinedAt=now`; the goal is not re-prompted until
  qualifying evidence includes at least one entry occurring after `declinedAt` (see Behavior §Decline).
- [ ] AC6.5: Given `metAt` is present, Then `status='met'`, and vice-versa (DATA_MODEL inv. 7); `met` is never changed
  by the runner.

### S7 — Reintroduction follow-up
- [ ] AC7.1: Given I confirm a `food_reintroduction` goal, Then a sheet asks "Would you like to set <food name>'s
  status?" with the four status chips (current status marked) and "Not now".
- [ ] AC7.2: When I tap a status, Then `FoodService.setTolerance(foodId, status)` is called (sets
  `toleranceUpdatedAt`, emits `food.toleranceChanged`) and an Undo snackbar appears; When I tap "Not now", Then the
  food is unchanged. The app never sets tolerance without this tap.

### S8 — Edits after confirmation ("needs review")
- [ ] AC8.1: Given a met goal, When any evidence entity is edited (`updatedAt > max(metAt, evidenceReviewedAt)`) or
  soft-deleted, Then the goal remains `met` and its list row and detail show the neutral note "Some entries behind
  this changed after you confirmed. Review" (no color change, no badge on tabs).
- [ ] AC8.2: When I choose "Keep as met", Then `evidenceReviewedAt=now` and the note disappears until a further change.
- [ ] AC8.3: When I choose "Mark as not met", Then (after a confirm sheet) `status='active'`, `metAt` and `evidenceIds`
  are cleared, and the runner re-evaluates; this is the only path from `met` back to `active`, and it is user-initiated.
- [ ] AC8.4: Given a met goal, Then its `rule`, `startDate`, `endDate`, and `type` are read-only; title and notes stay
  editable; "Try again" creates a new goal prefilled from it.

### S9 — Edit, pause, end, archive, delete
- [ ] AC9.1: Given an active or pending goal, When I edit its rule/dates (`/progress/goals/:goalId/edit`), Then the goal
  is saved and re-evaluated; a pending goal whose condition breaks returns to `active`.
- [ ] AC9.2: When I pause an active or pending goal, Then `status='paused'`; it is not evaluated and shows "Paused";
  When I resume, Then `status='active'` and it is re-evaluated immediately (may go to `pending_confirmation` or, if
  `endDate` has passed unmet, to `missed`).
- [ ] AC9.3: Given an active goal whose `endDate` < today and the condition was not met over the period (all needed
  days closed and all reintroduction windows closed), Then the runner sets `status='missed'`, `endedBy='window'`,
  displayed as "Ended — This goal's time window ended." with [Try again] [Archive]; never "Failed"/"Missed".
- [ ] AC9.4: When I tap "End goal" on an active goal, Then `status='missed'`, `endedBy='user'`, `endDate=today` if absent.
- [ ] AC9.5: When I archive a met/ended goal, Then `archivedAt=now` and it moves to the collapsed "Archived" group;
  Unarchive clears it. Delete = soft delete with Undo snackbar.
- [ ] AC9.6: Given a pending goal whose `endDate` passes, Then it stays `pending_confirmation` (the user can still
  confirm).

### S10 — Module off / unknown metric
- [ ] AC10.1: Given a goal whose metric's module is disabled, Then the runner skips it and the UI shows
  "Paused · <Module> is turned off" (derived; stored status unchanged); re-enabling re-evaluates within 1 s.
- [ ] AC10.2: Given an imported goal with an unregistered `metricId`, Then it is kept, never evaluated, and shown as
  "Unavailable in this version of the app" with only Archive/Delete actions.

### S11 — Progress display
- [ ] AC11.1: Goals list groups: Ready to confirm · Active · Met · Paused / Ended (collapsed) · Archived (collapsed);
  each row shows a text progress label (bar is decorative, `aria-hidden`).
- [ ] AC11.2: Progress labels: days_meeting "Last 7 days: 4 of 5 needed"; every_day "Day 4 of 7"; streak "12 of 14
  logged days without a symptom at 5+" or "0 of 14 logged days — the count restarted on Oct 22."; count "2 of 3 in a
  row" (+ "· 1 waiting (6 h window)" when pending; reset notice per AC3.6); reach "Now: ④ Pureed · Goal: ⑤ Soft foods
  or later" / "Latest: 58.4 kg · Goal: at least 60 kg".
- [ ] AC11.3: Today shows a slim strip "<n> active · <first active goal label> ▸" when ≥ 1 active goal exists, and no
  strip otherwise.

## Data

### Goal — table `goals` (DATA_MODEL §3.11; table in Dexie v1)
Existing fields used as defined: `title, type, rule, startDate, endDate?, status, statusChangedAt, metAt?,
evidenceIds, lastEvaluatedAt?, lastProgress?, notes?` + common fields.
- `title`: defaults to the review sentence; user-editable 1–120 chars. Meaning always comes from `rule`.
- `startDate`: default today; allowed range `[profile.surgeryDate ?? today − 365, today + 365]`.
- `evidenceIds: { entity: EvidenceEntity; id: Uuid }[]`, ≤ 200 refs, where
  `EvidenceEntity = 'meals' | 'reactions' | 'dailyHealth' | 'exerciseSessions' | 'dietStageEntries'`.

**DATA_MODEL change required (Goal)** — all optional, non-indexed (no Dexie bump); add to the v1 Zod baseline
before v1 ships so `exportVersion` stays 1:
| Field | Type | Purpose |
|---|---|---|
| `declinedAt` | `Instant` | "Not yet" — suppresses re-prompt for the same evidence (UX F12) |
| `evidenceReviewedAt` | `Instant` | "Keep as met" after evidence changed (S8) |
| `endedBy` | `'window' \| 'user'` | distinguishes window end from user "End goal" (both `status='missed'`) |
| `archivedAt` | `Instant` | Archive action (UX §6.14 "Archive") |

**DATA_MODEL change required (GoalRule refinements)** — Zod refinements, no shape change:
`days_meeting`: `1 ≤ requiredDays ≤ windowDays ≤ 31`; `every_day`: `days` in 1–365, or absent only when goal
`endDate` is set; `streak`: `days` 1–365; `count`: integer `target` 1–50; `params` must pass the metric's
`paramsSchema`; `count` only with `kind:'period'` metrics; `reach` only with `kind:'point'` metrics (and on `diet.stageOrder` only `comparator:'gte'`, `target` 1–7 = `DietStage.order`, D17); `days_meeting |
every_day | streak` only with `kind:'daily'` metrics. Add `EvidenceEntity` enum and the Goal↔DietStageEntry evidence
edge to the ER diagram.

**ARCHITECTURE §8 refinement required (MetricDefinition)**:
```ts
type DayValue = { value: number | null; partial?: boolean };   // partial: true value ≥ value (lower bound)
interface MetricDefinition<P = unknown> {
  id: MetricId; moduleId: ModuleId; labelKey: string;
  unit: 'ml' | 'g' | 'min' | 'count' | 'steps' | 'score' | 'kg' | 'stageOrder' | 'h' | 'bristol' | 'none';
  kind: 'daily' | 'point' | 'period';                 // + 'period' for food.cleanExposures
  missingData: 'zero' | 'unknown' | 'zero_if_observed';
  monotoneWithinDay: boolean;                         // value can only rise during a day
  goalSelectable: boolean;                            // shown in goal builder (else trends-only)
  paramsSchema: z.ZodType<P>;
  computeDay?(agg: DailyAggregate, params: P): DayValue;
  computePoint?(ds: MetricDataset, at: Instant, params: P): { value: number | null; ref?: EvidenceRef };
  computePeriod?(ds: MetricDataset, range: LocalDateRange, params: P, now: Instant): PeriodResult;
  evidence(ds: MetricDataset, days: LocalDate[], params: P): EvidenceRef[];
}
```
Also `reactions.maxSeverity` params gain `symptomCode?` (ARCHITECTURE lists only `symptomGroup?`).

**Indexes:** `goals.status` (existing) for active/pending lists. Archive/deleted filtered in memory (≤ 100 goals).

**Export / import (spec 007):** goals exported with tombstones; CSV `goals.csv` columns: `id, title, type, type_label,
rule_kind, metric_id, params_json, comparator, target, required_days, window_days, days, start_date, end_date,
status, status_label, met_at, evidence_count, ended_by, archived_at, notes`. Import: unknown `metricId` preserved
(S10); goals re-evaluated on `import.completed`. `evidenceIds` pointing at missing rows are kept and rendered "Entry
no longer available".

**Migration:** none (new fields optional; table exists). Metric ids below are a **persistent contract**: renaming
requires a Dexie upgrade + importer step rewriting `rule.metricId`.

### Metric catalog (`domain/metrics/definitions/*.ts`, registered in `domain/metrics/registry.ts`)
All daily metrics read a `DailyAggregate` built once per run by `domain/aggregates/daily-aggregates.ts` from live
(non-deleted) rows only. "Eaten item" = `percentEaten` absent or > 0 (ADR-0009, DATA_MODEL §3.6).

| metricId | Module | Kind | Unit | Params | Formula (per `localDate` unless stated) | Missing data | Mono. | Goal UI |
|---|---|---|---|---|---|---|---|---|
| `meals.count` | meals | daily | count | — | # live meals with `mealType ≠ 'drink'` and ≥ 1 eaten item | zero_if_observed | ✔ | Meals/day |
| `fluids.ml` | meals | daily | ml | — | `dailyHealth.fluidMlOverride ?? Σ toMl(qty, unit) × (percentEaten ?? 100)/100` over `isFluid` items; `partial` if no override and any fluid item's unit isn't volume | zero_if_observed | ✔ | Fluids |
| `nutrition.proteinG` | meals | daily | g | — | Σ item protein (item `proteinG` or food per-unit derivation as defined in spec 004) over eaten items; `partial` if any eaten item has no protein value; `null` if none has one | unknown | ✔ | Protein g |
| `nutrition.fiberG` | meals | daily | g | — | as protein with fiber | unknown | ✔ | Fiber g |
| `exercise.minutes` | exercise | daily | min | `{activity?: ExercisePreset}` | Σ `durationMinutes` of sessions (filtered by activity) | zero | ✔ | Walk min (`activity:'walk'`), Exercise min |
| `exercise.steps` | exercise | daily | steps | — | Σ `steps` over sessions with steps; `null` if none recorded | unknown | ✔ | Steps; milestone "Steps in a day" |
| `reactions.maxSeverity` | reactions | daily | score | `{symptomGroup?} \| {symptomCode?}` | max `severity` of reactions (by `localDate`) in scope; `0` if none | zero_if_observed | ✔ | Symptom-free stretch |
| `checkin.overall` / `.energy` / `.pain` / `.mood` / `.appetite` | daily-health | daily | score | — | `dailyHealth.<field>` | unknown | ✗ | trends only (v2) |
| `sleep.hours` | daily-health | daily | h | — | `dailyHealth.sleepHours` | unknown | ✗ | trends only |
| `sleep.quality` | daily-health | daily | score | — | `dailyHealth.sleepQuality` (scale per spec 006) | unknown | ✗ | trends only |
| `bowel.bmCount` | bowel | daily | count | — | `dailyHealth.bmCount` | unknown | ✗ | trends only |
| `bowel.bristolType` | bowel | daily | bristol | — | `dailyHealth.bristolType` | unknown | ✗ | trends only |
| `ostomy.emptyings` | ostomy | daily | count | — | `dailyHealth.ostomyOutput.emptyings` | unknown | ✗ | trends only |
| `ostomy.volumeMl` | ostomy | daily | ml | — | `dailyHealth.ostomyOutput.volumeMl` | unknown | ✗ | trends only |
| `body.weight` | daily-health | point (+daily view) | kg | — | point: latest `dailyHealth.weight` (→ kg) with `localDate ≤ date(at)`; daily view: that day's weight | unknown | ✗ | Milestone weight |
| `diet.stageOrder` | diet | point | stageOrder | — | `order` of the `DietStageEntry` open at `at` (`domain/diet/stage-at.ts`); `null` before first entry | unknown | ✗ | Milestone stage |
| `food.cleanExposures` | meals (+reactions) | period | count | `{foodId: Uuid; severityThreshold: 1–10 (default 5); onsetWindowMin?: 60–1440; preparation?: Preparation}` | **Current run of consecutive clean exposures (D17, "in a row").** Exposures (ADR-0009: live meal containing `foodId` [and `preparation`], one per meal) with `eatenAt` in period, ordered by `eatenAt` asc (tie: meal `id`). Each is **reset** if a live reaction with `severity ≥ threshold` explicitly links its meal (`mealIds` contains it — ADR-0009 rev 3 `isFollowedBy`, linked only, D18; immediately, even while its window is open); **clean** if its window has closed (`eatenAt + W ≤ now`) with no such reaction; else **pending**. `value` = # clean exposures after the most recent reset exposure (pending ones neither add nor reset). Also returns `pending`, `resets`, `bestRun`, `lastReset? {mealId, eatenAt}` | n/a | n/a | Reintroduce a food |

"Logged day" (also called "observed day"; D17) = a `localDate` with ≥ 1 live (non-deleted) meal or drink, reaction
(any symptom, severity or link state), `DailyHealth` row, or exercise session. Diet-stage changes, goals, alerts and
settings do not make a day logged. `zero_if_observed` → value 0 on logged days with no matching entries, `null`
(unknown) otherwise.
Metrics for check-in fields are `goalSelectable:false` in v2 because the UX builder (§6.14) does not offer them;
enabling them later is a builder change only.

### D13 example goals → metric + rule (all must be creatable and tested)
| D13 example | type | GoalRule |
|---|---|---|
| Walk ≥ 20 min on 5 of 7 days | habit_target | `days_meeting(exercise.minutes{activity:'walk'}, gte, 20, requiredDays 5, windowDays 7)` |
| ≥ 1.5 L fluids daily | habit_target | `every_day(fluids.ml{}, gte, 1500, days 7)` (days user-chosen; default 7) |
| 5 meals/day | habit_target | `every_day(meals.count{}, gte, 5, days 7)` |
| Protein ≥ 60 g | habit_target | `every_day(nutrition.proteinG{}, gte, 60, days 7)` |
| No reaction ≥ severity 5 for 14 days | symptom_free_streak | `streak(reactions.maxSeverity{}, lt, 5, days 14)` |
| Eat food X N times in a row with no reaction ≥ threshold | food_reintroduction | `count(food.cleanExposures{foodId:X, severityThreshold:T}, target N)` (current run ≥ N) |
| Reach a diet stage (e.g. Soft) or any later stage | milestone | `reach(diet.stageOrder{}, gte, 5)` (always `gte`) |
| Weight target (e.g. ≥ 60 kg) | milestone | `reach(body.weight{}, gte, 60)` |
| Steps target (e.g. ≥ 3,000 in a day) | milestone | `days_meeting(exercise.steps{}, gte, 3000, requiredDays 1, windowDays 1)` |

## Behavior & rules

### Evaluation period and day closure
- Period `P = [startDate, min(endDate ?? ∞, today)]` (local dates in the device's current zone; entries keep their
  stored `localDate`, ADR-0008).
- A day `d < today` is **closed**. Today is **open**: an open day counts as satisfying only if the metric is
  `monotoneWithinDay`, the comparator is `gte` or `gt`, and `value cmp target` is already true (a partial value is a
  lower bound, so it may satisfy `gte/gt`). Otherwise today is "pending" (neither satisfying nor failing).
- `DayValue` with `value=null` → **unknown** day. With `partial=true` → can satisfy `gte/gt` only; never `lte/lt/eq`.

### Rule semantics (`domain/goals/evaluate.ts`, exhaustive switch on `rule.kind`)
| kind | conditionMet when | Unknown days | Evidence (earliest qualifying) |
|---|---|---|---|
| `days_meeting` | ∃ a span of `windowDays` consecutive calendar days starting ≥ `startDate` (and ending ≤ `endDate` if set; may extend past today) containing ≥ `requiredDays` satisfying days in `P` | count as not satisfying | contributing entries on the satisfying days of the earliest span |
| `every_day` | ∃ `days` consecutive calendar days in `P`, all satisfying (or, if `days` absent, every day of `[startDate,endDate]` satisfies and the last day is closed or satisfying-open) | break the run | contributing entries for each day of the run |
| `streak` | ∃ a run of `days` consecutive **logged** days in `P` (D17), all satisfying; unlogged days are skipped (neither count nor break); a logged failing day resets the count to 0 | skipped (not counted, not breaking); confirm screen states how many were skipped | per day: the `DailyHealth` row if present, else that day's meals/reactions/exercise (max 3 refs/day) |
| `count` | `computePeriod(P).value ≥ target`, i.e. the **current** run of consecutive clean exposures ≥ `target` (D17); a later reset before confirmation makes it false again | n/a | the clean exposures (meals) of the current run, labelled "1st/2nd/3rd in a row" |
| `reach` | weight (`body.weight`): ∃ instant in `[start of startDate, min(end of endDate, now)]` where the point value `cmp target` holds. Stage (`diet.stageOrder`, D17): the stage open at `t = min(end of endDate, now)` has `DietStage.order ≥ target` — stage X or any later stage in stage order counts, including jumping past X; an earlier stage does not | n/a | the first satisfying `DailyHealth` (weight) or the open `DietStageEntry` (stage) |

`evaluateGoal(goal, dataset, now, registry) → { conditionMet; progress: { current; target; label }; evidence:
EvidenceRef[]; evidenceKey: string; skippedDays?: number; pendingCount?: number }` where `evidenceKey` = stable hash
of sorted evidence refs.

### Missing-day rule (summary)
`zero` metrics: no entries → 0. `zero_if_observed`: 0 on logged days, unknown otherwise. `unknown`: no value →
unknown. Unknown days never satisfy; they break `every_day` runs, are non-satisfying in `days_meeting`, and are
skipped in `streak` (D17: a symptom-free streak counts only logged days — unlogged days neither extend nor break it;
a logged day where an `unknown`-policy metric has no value is also skipped). Today (open) is never counted for `lt`
streaks until it closes.

### Transitions (`domain/goals/transitions.ts`, pure)
| From | Event | To | Writes |
|---|---|---|---|
| active | runner: conditionMet and not suppressed by `declinedAt` | pending_confirmation | `statusChangedAt` |
| pending_confirmation | runner: condition no longer met | active | `statusChangedAt` |
| pending_confirmation | user confirm (re-evaluated, same `evidenceKey` or still met) | met | `metAt`, `evidenceIds`, `statusChangedAt` |
| pending_confirmation | user "Not yet" | active | `declinedAt`, `statusChangedAt` |
| active | runner: `today > endDate`, not met, nothing pending | missed | `endedBy:'window'` |
| active / pending | user End | missed | `endedBy:'user'`, `endDate` |
| active / pending | user Pause | paused | |
| paused | user Resume | active (then runner) | |
| met | user "Mark as not met" | active | clear `metAt`, `evidenceIds`, `evidenceReviewedAt` |
| missed | user Try again | (new goal created; old unchanged) | |
`met` is never changed by the runner; `paused`, `missed`, archived, deleted goals are not evaluated.

### Decline ("Not yet") suppression
With `declinedAt` set, the evaluator requires the evidence to include ≥ 1 entry occurring after `declinedAt`:
`days_meeting` — a span ending on a local date > date(declinedAt); `every_day`/`streak` — a run whose last day >
date(declinedAt); `count` — the current run must contain at least one clean exposure with `eatenAt > declinedAt`;
`reach` — a satisfying point after `declinedAt`. Otherwise the goal stays `active` with its normal progress.

### Triggers (ADR-0010; goals module `eventHandlers`)
| Trigger | Scope re-evaluated |
|---|---|
| `meal.saved/deleted/restored`, `reaction.*`, `dailyHealth.saved`, `exercise.saved/deleted/restored` | active + pending goals whose period contains the event `localDate` (for `food.cleanExposures`, also `localDate − 1` because windows cross midnight) |
| `dietStage.changed`, `dietStage.cleared` | goals using `diet.stageOrder` (`cleared`: an Undo emptied the stage history — user decision 2026-10-25, spec 003 AC11) |
| `settings.updated` | goals using `food.cleanExposures` without `onsetWindowMin` (window changed); all goals if modules changed |
| `profile.updated` | all (module defaults may change) |
| `import.completed` | all |
| reconcile: `app.started`, `day.rolledOver`, `network.online` | all active + pending (closes yesterday; `missed` transitions; reintroduction windows that closed) |
| goal created/edited/resumed/unmarked | that goal, immediately |
Handlers debounce 500 ms and coalesce dates. Open reintroduction windows close without an event; reconcile on
`app.started`/`day.rolledOver` and the "Ready to confirm" check on Today mount (runner call if `lastEvaluatedAt`
> 15 min old) cover it (see OQ-6).

### Other rules
- Targets/units: stored canonical (ml, g, min, steps, kg, stageOrder); display via user units; weight compared at 0.1 kg.
- Metrics of disabled modules: hidden in the builder; goals using them skipped and shown paused (derived).
- Deleted foods: a reintroduction goal for a soft-deleted food keeps evaluating (history renders from `foodName`).
- Time zones: days are stored `localDate`s; "today" is the device's current local date.
- Goal copy follows UX §9: "Ended" not "Missed"; restart copy factual; no exclamation marks.

## UX notes
Follow UX F11, F12, §6.2 v2 additions, §6.14. Routes: `/progress/goals`, `/progress/goals/new`,
`/progress/goals/:goalId`, `/progress/goals/:goalId/confirm`. **UX addition required:** `/progress/goals/:goalId/edit`
(prefilled step 2 of the builder) — not in UX §4.2. Goal detail shows: sentence, status, progress label, evidence
(or current-window entries), actions by status (Edit · Pause/Resume · End goal · Archive · Delete · Try again ·
Review). Milestone stage builder has no comparator choice: "Reach <stage> or a later stage" (`gte`, D17).
Reintroduction copy always says "in a row": builder (AC3.1), card "2 of 3 in a row", reset notice "A reaction after
<food> reset this to 0 of 3 in a row.", confirm "You ate <food> 3 times in a row without a symptom at 5 or more.",
evidence rows "1st in a row · Oct 20 · Lunch ▸". Streak copy says "logged days".
Builder copy for nutrition "at most" targets: "Counted only on days where every food has a value entered."

## Safety & privacy
- Goals are the user's own; the app never suggests targets or says a target is healthy/unhealthy.
- Confirmation is always the user's; reintroduction never sets tolerance automatically (D4).
- Neutral wording: no "failed", "missed", "broke your streak"; streak reset copy states the date only.
- Weight goals: no praise/body comments (UX §9 rule 10).
- No goal content in URLs (UUIDs only) or titles. `health-data-privacy.md` applies.

## Technical Design
**Stage events (user decision 2026-10-25):** the goal runner re-evaluates `diet.stageOrder` goals on `dietStage.changed`
*and* on `dietStage.cleared` (spec 003 AC11: an Undo of a first stage leaves no stage; the metric is then unknown).

**Architecture fit.** ADR-0004 (metric registry), ARCHITECTURE §8 (evaluator, transitions, runner), ADR-0010
(events + reconcile), ADR-0002 (module `goals` with `dependsOn` any metric-providing module; build flag
`VITE_FLAG_GOALS`; `defaultEnabled: () => true`).

**Domain (pure, no Dexie/clock):**
- `domain/metrics/registry.ts` + `definitions/{meals,fluids,nutrition,exercise,reactions,checkin,sleep,bowel,ostomy,body,diet,food}.ts`.
- `domain/aggregates/daily-aggregates.ts`: `buildDailyAggregates(dataset, range) → Map<LocalDate, DailyAggregate>`
  (shared with 004 Today tiles and 010 trends).
- `domain/correlation/exposures.ts`: `exposuresForFood`, `isFollowedBy` (single source for ADR-0009 semantics, reused
  by `food.cleanExposures` and 010).
- `domain/goals/evaluate.ts`, `domain/goals/transitions.ts`, `domain/goals/describe.ts` (review sentence + progress
  label keys), `domain/goals/schemas.ts` (GoalRule refinements).

**Application:**
```ts
// illustrative
interface GoalService {
  create(draft: GoalDraft): Promise<Goal>;
  update(id: string, patch: GoalEditable): Promise<Goal>;          // rule/dates only when active|pending|paused
  confirm(id: string, evidenceKey: string): Promise<{ ok: true; goal: Goal } | { ok: false; reason: 'no_longer_met' }>;
  decline(id: string): Promise<Goal>;
  pause(id: string): Promise<Goal>;  resume(id: string): Promise<Goal>;
  end(id: string): Promise<Goal>;    archive(id: string, on: boolean): Promise<Goal>;
  unmarkMet(id: string): Promise<Goal>;  acknowledgeEvidenceChange(id: string): Promise<Goal>;
  remove(id: string): Promise<void>;  restore(id: string): Promise<void>;
}
interface GoalRunner { evaluate(scope: { goalIds?: string[]; localDates?: LocalDate[] } | 'all'): Promise<void>; }
```
`GoalRunner` (`application/goals/goal-runner.ts`): load evaluable goals (`status ∈ {active, pending}`, module enabled,
metric registered, not archived/deleted) → compute union date range needed (max window/streak lookback, reintroduction
period) → ranged loads via repositories (`meals.listByLocalDateRange`, `meals.listByFood`, `reactions` by
`observedAt`, `dailyHealth`, `exercise`, `dietStageEntries.all`) → build aggregates once → `evaluateGoal` per goal →
`transitions` → write only changed goals in one transaction (base repository; change rows). Needs-review state is
derived in a read hook: `useGoalEvidenceState(goal)` loads evidence rows and compares `updatedAt/deletedAt` with
`max(metAt, evidenceReviewedAt)`.

Repositories: `GoalsRepository extends Repository<Goal>` with `listByStatus(statuses)`; reads in features via
`useLiveQuery`. Feature slice `features/goals/` (list, builder steps, detail, confirm, Today card/strip
contributions, reintroduction follow-up sheet calling `services.foods.setTolerance`).

**Performance.** Reference dataset (20 goals, 730 days): evaluation < 100 ms; aggregate build O(rows in range);
evaluator O(days × goals); `food.cleanExposures` via `*foodIds` index + reactions in `[min eatenAt, max eatenAt + W]`.

## Test plan
| Test | Level | ACs |
|---|---|---|
| Builder emits the exact `GoalRule` for every D13 example row; review sentences | unit `describe.test.ts` + RTL | 1.2, 1.3, 2.1, 2.2, 3.1, 4.1–4.3 |
| GoalRule/params Zod refinements (bounds, kind↔metric kind, unknown metricId, every_day needs days or endDate) | unit | 1.4, 1.5 |
| Each metric `computeDay/Point/Period` incl. partial, null, zero_if_observed, drinks excluded from `meals.count`, percentEaten 0, fluid override | unit per definition | catalog, 5.1 |
| `food.cleanExposures`: linked only (window-only reactions ignored), severity threshold, open window pending, deleted meal/reaction ignored, preparation filter, DST window | unit | 3.1, 11.2 |
| In a row (D17/D18): run resets to 0 only on a qualifying reaction linked to a meal containing the food; not-food-related / below-threshold / linked-to-other-meal / unlinked-but-in-window never reset; late-logged reaction resets at its eating's `eatenAt` position; tie order by meal id; pending eating neither adds nor resets; reset inside open window immediate; pending → active on reset; reset-notice and "in a row" copy | unit + RTL | 3.3–3.6, 11.2 |
| Logged days (D17): unlogged days skipped (neither extend nor break); each entry type makes a day logged; stage change alone does not; skipped count on confirm | unit | 2.3, 11.2 |
| Stage milestone (D17/D18): current order ≥ target met (incl. jump 4 → 6/7); lower not met; regression while pending → active; no `eq` in builder | unit + RTL | 4.1, 4.1a |
| Evaluator per kind: today open/closed rules (gte vs lt), unknown days, streak skip/reset, days_meeting span extending past today, reach before startDate | unit `evaluate.test.ts` (fixed clock, synthetic zones) | 5.1, 2.1, 4.4, 11.2 |
| Transitions table incl. met never auto-reverts, pending stays at endDate, missed only when nothing pending | unit `transitions.test.ts` | 5.2, 6.5, 9.3, 9.6 |
| Decline suppression for each kind | unit | 6.4 |
| Runner: event → debounced eval → status write; lost event recovered by reconcile; no writes when unchanged; skip paused/met/archived/module-off/unknown metric | service test (fake-indexeddb, stub bus) | 5.1–5.3, 5.5, 10.1, 10.2 |
| Confirm: success writes metAt/evidenceIds; race → no write + message | service test + RTL | 6.1–6.3, 6.5 |
| Reintroduction follow-up calls `setTolerance` only on tap; Not now no-op; Undo | RTL + service | 7.1, 7.2 |
| Needs-review derivation and Keep/Unmark actions | unit hook + RTL | 8.1–8.4 |
| Edit/pause/resume/end/archive/delete flows | service + RTL | 9.1–9.5 |
| List grouping, progress labels, Today card + strip | RTL | 11.1–11.3, 5.1 |
| Export/import: goals with new fields round-trip; unknown metricId preserved; dangling evidence renders | integration (007 harness) | 10.2 |
| E2E 390×844: create walk goal → log 5 walks (backdated) → Today "Ready to confirm" → Review → Yes → "Met" | Playwright | 5.1, 6.2 |
| Perf smoke: all goals on two-year dataset < 100 ms (×3) | perf | 5.4 |
| Copy lint: goal strings contain none of "failed", "missed", "streak broken", "!"; every reintroduction string contains "in a row"; streak progress strings contain "logged days" | unit on `strings.ts` | 9.3, 3.1, 3.6, 11.2, safety |

## Open questions
| # | Question | Owner | Resolution |
|---|---|---|---|
| OQ-1 | Streak counts **logged (observed) days** and skips days with no entries (proposed) vs calendar days where any gap resets. | User | **Resolved 2026-10-24 (D17):** logged days only (meal/drink, reaction, check-in or exercise); unlogged days neither extend nor break; skipped count shown on confirm |
| OQ-2 | Reintroduction: N clean times in total (proposed; reactions ≥ threshold don't reset) vs N **consecutive** clean times. | User | **Resolved 2026-10-24 (D17):** N times **in a row**; a qualifying reaction linked to a meal with the food resets the run to 0 (explicit links only, D18); ordered by `eatenAt` |
| OQ-3 | ADR-0009 "timed" matches include reactions with `mealIds=[]` and `linkUnsure=false` ("Not food-related", UX D-15). Should those break a reintroduction? | Architect + user | **Superseded 2026-10-24 (D18):** timed matching removed; only explicit meal links count; not-food-related never breaks a reintroduction. |
| OQ-4 | Stage milestone default: "this stage or later" (`gte`, proposed) vs exact stage — D1 says stages are not strictly ordered (Low-residue vs Soft). | User | **Resolved 2026-10-24 (D17):** met when current stage `order` ≥ X's `order` (jumping past counts; Low-residue (6) counts for a Soft (5) goal); `eq` option removed |
| OQ-5 | UX progress label "This week: 4 of 7 days" implies calendar weeks; spec uses rolling windows ("Last 7 days"). | UX designer | Proposed rolling |
| OQ-6 | Add an `app.resumed` event (visibilitychange → visible) so reintroduction windows closing mid-day are noticed without a Today mount check? | Architect | **Architect ruling:** added `app.resumed` (throttled 15 min) → reconcile (ARCH §7, ADR-0010). |
| OQ-7 | Nutrition "at most" goals (e.g. fiber ≤ 15 g) only count days where every eaten item has a value — acceptable, or should drinks without a value count as 0? | User / spec 004 | Proposed: as written |
| OQ-8 | Route `/progress/goals/:goalId/edit` is not in UX §4.2 — add it. | UX designer | Proposed add |
| OQ-9 | D17 "Not sure" handling for reintroduction resets. | User | **Resolved 2026-10-24 (D18):** "Not sure" no longer exists; a qualifying reaction resets the run only for foods in the meals it is explicitly linked to. |
| OQ-10 | Stage milestone evaluates the stage open **now** (D17 "current stage"); a stage reached then left before the user confirms returns the goal to `active`. Acceptable? | User | **Resolved 2026-10-24 (D18):** confirmed — regressing before confirmation returns the goal to not met (`active`). |
| OQ-11 | Exercise-only days count as logged days for streaks? | User | **Resolved 2026-10-24 (D18):** confirmed — yes. |
