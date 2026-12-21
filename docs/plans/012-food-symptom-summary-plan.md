# Plan — 012 Food & symptom summary
Spec: docs/specs/012-food-symptom-summary.md · Branch: feat/012-food-symptom-summary · Release: v1 · Estimate: 1 session · Status: In review
Depends on: plans 004 (foods list, exposures), 005 (reactions)

## Approach
Add a pure one-pass summary over meals and reactions using the existing exposure rules, join it into the foods list
hook, and show one extra line per row plus a "Most symptoms after" sort and the observation caveat. No schema or export
change. Lighter process (user decision 2026-11-10): build + tests, covered by the final v1 review.

## Progress
| Phase | Tasks | Done |
|---|---|---|
| A — Summary, list UI, E2E | 3 | 3 |

## Phase A — Summary, list UI, E2E
Goal: AC1–AC7 · Exit criteria: lint, lint:copy, typecheck, unit tests, build and Chromium E2E green; AC1–AC7 ticked.
- [x] 012-A1 — Pure food summary
  - Files: `src/domain/correlation/food-summary.ts`, `food-summary.test.ts`, `src/test/perf/food-summary.test.ts`
  - Deviation: perf file named `food-summary.test.ts` (folder convention, see `src/test/perf/README.md`); the exposure
    rule is shared via a new `exposedFoodIds(meal)` in `exposures.ts` (also used by `exposureCounts`).
  - Do: `summarizeFoods(meals, reactions)` → per food `{ n, m }` in one pass, reusing `indexLinkedReactions` and the exposure rule.
  - Tests: unit (AC1, AC2, AC5, AC7 scenarios), perf on the two-year dataset (AC6).
  - Satisfies: AC1, AC6, AC7
- [x] 012-A2 — Foods list row line, sort, caveat
  - Files: `src/features/foods/hooks/useFoodsList.ts`, `components/FoodsList.tsx`, `strings.ts`, `FoodsList.test.tsx`
  - Deviation: the row's old "Eaten n× · last <date>" line (from `useCount`) became two lines — the spec 012 summary
    line, then "Last eaten <date>" (+ "· Hidden") — so the row doesn't show two different "Eaten" counts. The caveat
    reuses `evidence.caveat`; "Not eaten yet" rows don't add the too-few label.
  - Do: row text "Eaten N · symptoms after M" / "Not eaten yet" / "· too few to see a pattern"; sort `symptoms` ("Most symptoms after"); caveat footer when any M > 0.
  - Tests: RTL for each AC.
  - Satisfies: AC1–AC5
- [x] 012-A3 — E2E and docs
  - Files: `test/e2e/food-summary.spec.ts`, `docs/USER_GUIDE.md`, `docs/ROADMAP.md`
  - Do: E2E log meal → linked symptom → see count; user-guide section "See which foods are followed by symptoms"; roadmap 012 → Done; tick 004 AC35 (closed by 012 AC7).
  - Deviations: roadmap 012 set to **In review** (Done after the final v1 review). `useFoodEvidence` still had the
    pre-005 stub returning no reactions, so food detail always said "0 of N"; it now reads live reactions linked to
    the food's meals (labels via `storedSymptomLabel`, exported from the reactions feature) — needed for 004 AC35 to
    be true and for detail to agree with the list. RTL test added in `FoodDetail.test.tsx`.
  - Satisfies: AC1, AC7

## AC coverage
| AC | Task(s) |
|---|---|
| AC1 | 012-A1, 012-A2, 012-A3 |
| AC2 | 012-A2 |
| AC3 | 012-A2 |
| AC4 | 012-A2 |
| AC5 | 012-A2 |
| AC6 | 012-A1 |
| AC7 | 012-A1, 012-A3 |

## Done checklist
- [x] All ACs ticked
- [x] lint, lint:copy, typecheck, unit tests, build, Chromium E2E green
- [x] Included in the final v1 code review (docs/reviews/007-012-v1-final-review.md, approve with nits after fixes)
- [x] User guide and roadmap updated
