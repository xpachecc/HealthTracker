# ADR-0004 — Metric registry for goals
Status: Accepted · Date: 2026-10-24 · Related: D13, ADR-0002, ARCHITECTURE §8, DATA_MODEL §3.11

## Context
Goals must be auto-evaluated from logged data and confirmed by the user (D13); free-text goals are forbidden
(data-model rule). Four goal types exist now; new modules (medications, imported steps) will add measurable
quantities later. Evaluation must be pure, testable, and fast over two years of data.

## Decision
- A **metric registry** in `domain/metrics/registry.ts` maps a `MetricId` (e.g. `fluids.ml`, `exercise.minutes`,
  `reactions.maxSeverity`, `food.cleanExposures`, `diet.stageOrder`) to a pure `MetricDefinition`: `moduleId`,
  `labelKey`, `unit`, `kind` (`daily` | `point`), `paramsSchema` (Zod), `missingData` policy, `computeDay` /
  `computePoint`, and `evidence`.
- A goal stores `rule: GoalRule`, a closed discriminated union (`days_meeting`, `every_day`, `streak`, `count`,
  `reach`) that references a `metricId` + validated `params`, a comparator, and a target. `type` is only the UX
  category.
- `domain/goals/evaluate.ts` is pure and exhaustive over `rule.kind`; `transitions.ts` encodes status changes; the
  application `GoalRunner` loads only needed date ranges, builds `DailyAggregate[]` once per run, and persists status.
- `met` requires user confirmation (sets `metAt`, `evidenceIds`); `met` never auto-reverts; unconfirmed
  `pending_confirmation` reverts to `active` if edits break the condition.
- Metrics of disabled modules are hidden from the builder and their goals are not evaluated (shown as paused).

## Consequences
- + Every goal is evaluable by construction; adding a metric = one pure function + tests.
- + Evaluation is deterministic and unit-testable with fixtures (DST, missing days, edits).
- + The same metrics feed reports/trends.
- − Unknown `metricId` after a downgrade/import from a newer version → goal shown as "unavailable", never dropped.
- − Metric ids are a persistent contract: renames need a migration.

## Alternatives considered
- **Hard-coded evaluator per goal type** — simpler initially, but each new quantity edits the evaluator switch.
- **User-defined formulas / query DSL** — flexible but untestable and hostile to a tired user.
- **Storing daily metric values in a table** — faster reads but stale-data risk; deferred until measured need.

## Amendments
- 2026-10-24 (rev 2) — `MetricDefinition` extended per spec 009: `kind` adds `period` (used by `count` rules, e.g.
  `food.cleanExposures`); `missingData` adds `zero_if_observed`; new `monotoneWithinDay`, `goalSelectable`; day values
  are `DayValue { value, partial? }` (partial = lower bound, may satisfy only gte/gt); units add `h`, `bristol`.
  Rule-kind ↔ metric-kind compatibility is a Zod refinement. Goal gains `declinedAt`, `evidenceReviewedAt`, `endedBy`,
  `archivedAt`.
- 2026-10-24 (rev 3, grill D17 — user decisions) — `streak` counts only **logged days** (≥ 1 live meal/drink,
  reaction, check-in row or exercise session); unlogged days neither extend nor break. `food.cleanExposures` returns
  the **current run of consecutive clean exposures** (ordered by `eatenAt`); a qualifying reaction explicitly linked to a
  meal containing the food resets it to 0 (no timing-only attribution — rev 3 note updated for grill D18), so a `count` goal means "N times in a row". `reach` on `diet.stageOrder` is met when the
  current stage's `DietStage.order` ≥ target (stage X or any later stage); comparator fixed to `gte`. No shape change;
  metric ids unchanged.
