# 012 — Food & symptom summary
Status: Approved · Milestone: v1 (simplified scope) · Updated: 2026-11-10

## Problem
The user's core goal is to see which foods tend to be followed by symptoms. Spec 004 shows this per food (food
detail evidence), but there is no single view across all foods. Full reports (spec 010) moved to the roadmap when the
user simplified the app on 2026-11-10, so v1 needs one small list that puts every eaten food side by side.

## Goals / Non-goals
- G1 One list of foods with: times eaten and times followed by a linked symptom.
- G2 Sort so the foods most often followed by symptoms come first.
- Non-goals: percentages, baselines, charts, date ranges, per-preparation/per-stage tables (all stay in spec 010,
  now on the roadmap); any new data, schema, or export change.

## User stories & acceptance criteria
### S1 — As the patient, I want to see which foods were most often followed by symptoms
- [x] AC1: Given `/progress/foods`, Then each food row also shows "Eaten N · symptoms after M", where N and M come
  from `foodEvidence` (spec 004 §B10: exposures = live meals with the food eaten; M = exposures with ≥ 1 explicitly
  linked, live, food-related reaction — no timing attribution, "Not food-related" never counts).
- [x] AC2: Given foods with N = 0 (e.g. user-created, never eaten), Then the row shows "Not eaten yet" instead.
- [x] AC3: Given the sort control, Then a new option "Most symptoms after" sorts by M descending, then N descending,
  then name A–Z; it is selectable alongside the existing sorts and is not the default.
- [x] AC4: Given the list shows any M > 0, Then the list footer shows the existing observation caveat from food detail
  (spec 004 AC37) — counts are observations from the user's own entries, not causes.
- [x] AC5: Given a food with N < 3, Then its row adds "· too few to see a pattern" (same rule as spec 004 AC36).
- [x] AC6: Given 2 years of synthetic data (`src/test/generators/`), Then computing the list's counts takes < 200 ms
  (one pass over meals and reactions, not one query per food).
- [x] AC7: Given spec 004 AC35's scenario (10 meals, one with `percentEaten = 0`, 2 linked reactions on one meal, a
  "Not food-related" reaction), Then the row shows "Eaten 9 · symptoms after 1" — closes 004 AC35 now that reactions
  (005) exist.

## Data
No new entities, fields, indexes, or migrations. Reads `foods`, `meals`, `reactions` via existing repositories.
Export/import impact: none.

## Behavior & rules
- Counts use the existing pure `foodEvidence`/`indexLinkedReactions` (domain/correlation/exposures.ts); add a batch
  helper that computes N/M for all foods in one pass.
- Wording is observational; no percentages (consistent with exposures.ts header and health-data-privacy.md).
- Counts update live (`useLiveQuery`) when meals or reactions change.

## UX notes
Extends the existing `/progress/foods` list (UX §6.11) — one extra line per row and one extra sort option. No new route.

## Safety & privacy
Observations only, sample size always visible, caveat shown. No network. Copy must pass `lint:copy`.

## Technical Design
- `src/domain/correlation/food-summary.ts` (pure): `summarizeFoods(meals, reactions) → Map<foodId, {n, m}>` reusing
  `indexLinkedReactions` and the exposure rule; unit + perf tests.
- `src/features/foods/hooks/useFoodsList.ts`: join summary; new sort `symptoms`.
- `src/features/foods/components/FoodsList.tsx` + `strings.ts`: row line, sort option, caveat footer.

## Test plan
| AC | Test |
|---|---|
| AC1, AC2, AC5, AC7 | unit `food-summary.test.ts` + RTL `FoodsList.test.tsx` |
| AC3 | RTL sort test |
| AC4 | RTL caveat test |
| AC6 | perf test on the two-year dataset |
| all | Chromium E2E: log a meal, log a symptom linked to it, see "symptoms after 1" on `/progress/foods` |

## Open questions
None (user chose "simple list" on 2026-11-10).
