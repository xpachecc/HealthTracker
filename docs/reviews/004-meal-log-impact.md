# Regression impact — 004 Meal log

Date: 2026-10-26 · Analyzer: `regression-impact-analyzer` skill · Scope: `git diff --name-only main...HEAD`
(178 files) · Companion review: [004-meal-log-review.md](004-meal-log-review.md)

## Change summary
Spec 004 adds the first high-volume entities. It replaces the 001 stubs with final schemas for `Food`,
`Meal`/`MealItem` and `Alert`. It adds:
- **Repositories:**
  - foods: `findLiveByKey`, `listRecent`, `listFavorites`, `listAllLive`, `getBySeedKey`;
  - meals: `localDate` and `foodIds` derived on `put` and on `bulkUpsert`; `listByLocalDate`, `listBetween`,
    `listByFood`;
  - alerts: `listForRelated`, `listUnread`, `listForMeal`.
- **Services:** `MealService` (log, update, delete, restore with alert diff and cascade), `FoodService` (resolve or
  create, favorite, hide, tolerance with undo, update, delete if unused), `FoodSeedService` (52 seed foods with fixed
  UUIDs) and `AlertService` (mark read, read-on-open for meals, mark all).
- **Pure domain:** stage rules, constraint match, messages, exposures and evidence, daily aggregates, unit conversion,
  food-name normalization, meal defaults, unit chips and repeat.
- **UI:** the meal form, Today tiles, fluids and timeline, meal detail, the Foods list, detail and edit, and the
  Notes & prompts inbox.

It changes shared code from 001–003:

| Shared surface | Change in 004 |
|---|---|
| `application/modules/types.ts` | `AddSheetTile.open(navigate)` (breaking signature, only `meals` uses it); `addSheetRepeat`; `exportTables` |
| `app/shell/QuickAddSheet.tsx` | Renders the Repeat contributions while the sheet is open |
| `app/shell/TodayScreen.tsx` | `today-timeline` slot; the EmptyState shows only when nothing is contributed |
| `app/modules.ts` | `meals` contributes routes, Meal and Drink tiles, the Repeat row and Today contributions; `core` contributes the alerts inbox routes and a Today alerts card |
| `repositories/dexie/base-repository.ts` | `softDelete(id, at?)` lets a cascade share one `deletedAt` |
| `repositories/dexie/meta-repository.ts`, `repositories/types.ts` | `meta.seedVersion` (validated as an integer ≥ 1) |
| `ui/` | New `AlertCard`, `PercentEatenPicker`, `PrepPicker`, `QuantityInput`, `UnitPicker`; `DateTimeField.withTime` |
| `app/services.ts` | Repos and services for meals, foods, alerts and seeds; the `meals.ensureSeeds` reconcile job on `app.started` and `import.completed` |

There is no Dexie bump. `exportVersion` stays 1.

## Impact map
| Changed | Dependents | Feature | Risk | Failure mode | Covered by test? |
|---|---|---|---|---|---|
| `MealService.resolveItems` (picked food kept only on an exact name and brand match) | Meal edit, Log again, Repeat (`copyMealForRepeat`); food detail and evidence; Foods list (`useCount`); **005** "Which meal?" picker (food names); **009** metrics by food; **010** exposures | meals, foods, reactions, goals, reports | **High** (review B-1) | After a food rename or brand edit, re-saving a stored meal links its items to a *new* food with the old name. Exposures, linked reactions and usage are split between two foods (reproduced). | No. Tests cover AC15 brand linking, but not rename-then-edit or repeat. |
| `domain/correlation/exposures.ts` (`foodEvidence`, `indexLinkedReactions`, `isFollowedBy`) | **005** reaction links (`mealIds`, `notFoodRelated`); **010** tolerance table and baseline; **009** reintroduction goals ("N clean eatings in a row") | reactions, reports, goals | **High** (contract) | Exposure = a live meal with an item of that food where `percentEaten` is absent or > 0, counted once per meal. Only explicit `mealIds` links count; `notFoodRelated` never counts. 005's `Reaction` schema must provide `mealIds: string[]`, `notFoodRelated: boolean` and `deletedAt`, exactly as `EvidenceReaction` expects. 010 must reuse these functions, not re-derive them. | `exposures.test.ts` (AC35 open until 005 provides reactions) |
| `domain/aggregates/daily-aggregates.ts` (`mealsCount`, `itemFluidMl`, `fluidAutoMl`, `nutrientG`, `buildDailyAggregate`) | **006** fluid auto-sum and `fluidMlOverride`; **009** metrics `nutrition.proteinG/fiberG`, `meals.count`, `fluids.ml`; **010** trends; Today tiles | daily-health, goals, reports | Med | `oz` counts as mass (→ `notCounted`). Non-volume units count only with an `mlPerUnit` snapshot. `percentEaten` scales the amount. Changing these changes every historical total. AC43 (edits are reflected in 006) is open. | `daily-aggregates.test.ts`, `convert.test.ts` |
| Alert pipeline (`stage-rules`, `constraint-match`, `messages`, `build-notes`, `alert-diff`, `AlertService`, `AlertsRepository.listForMeal`) | **005/006** red-flag alerts (`kind: 'red_flag'`, `source: 'static'`, relatedType `reaction`/`daily_health`/`day`) reuse the inbox, `AlertCard`, `markRead`; **011** AI refinement of rule alerts (`refinementStatus`, `supersedesId`) | alerts, ai-notes | Med | `diffAlerts` ignores alerts that are not `source: 'rules'` stage notes, so 011's AI alerts survive edits but are never cleaned up when their item is removed. 011 must handle that through `supersedesId` and the parent cascade. `listForMeal` scans every `meal_item` alert (review SF-1), and it runs on every detail open. Cascades key on `relatedParentId` (not indexed), so 005 must cascade reaction alerts through `[relatedType+relatedId]`. | `alert-service.test.ts`, `meal-service.delete.test.ts`, `alert-diff.test.ts`, `alerts-repository.test.ts` |
| Soft-delete cascade (`softDelete(id, at)`, restore matching `deletedAt`) | 005 reaction → its alerts; 006 daily health → its alerts; 007 import (tombstones) | all entries with alerts | Med | Restore finds alerts by an *equal* `deletedAt`. An import or merge that rewrites `deletedAt` on one side breaks the match. 007's LWW merge must keep the parent and child `deletedAt` equal. | Delete and restore cascade tests |
| `FoodSeedService` (fixed UUIDs, `seedKey`, `meta.seedVersion`, user-edit-wins) | **007** import and merge (no seed duplicates across devices); future `SEED_VERSION` bumps; Foods list | foods, export | Med | `meta.seedVersion` is not exported. On a replace import, imported seed rows keep the source device's values, and the bump logic only runs when the local `seedVersion` is behind. A device already at version N keeps a v1 file's older seed values (acceptable, but document it). The first-launch race and new seed rows in a later version can duplicate a user-made food with the same `nameKey` (review SF-2). | `food-seed-service.test.ts` (insert, idempotence, bump, tombstone) |
| `MealsRepository` derivation on `put` and `bulkUpsert` | 007 import (recomputes `localDate`/`foodIds`, as the spec requires); 006/009/010 day grouping | meals, import | Low | Derived from `eatenAt` plus the *stored* `tz`. An imported meal with a bad `tz` fails `IanaTz` validation and rejects the import. 007 must report this. | `meals-repository.test.ts` |
| `Food` schema (`hiddenAt`, `mlPerUnit` only for count default units, `tags` from a vocabulary or `custom:`, `tolerance`) | 005 nothing; 007 CSV `foods.csv`; 009 reintroduction goals by `foodId`; 010 tolerance table; 011 `StageCheckInput.foodName` | foods | Med | `tolerance` must only change through `setTolerance` (AC34 is open until 007, 009 and 010 confirm they never write it). New tags need a vocabulary update (persistent codes). | `food.test.ts`, `food-vocabularies.test.ts` |
| `AddSheetTile.open(navigate)` + `addSheetRepeat` | **005** Symptom tile, **006** Check-in tile, **008** Exercise tile | Quick-add | Low | The signature changed in 004. Later tiles must accept `navigate`. Repeat contributions render only while the sheet is open and must render nothing when there is no candidate. | `QuickAddSheet.test.tsx` |
| `today-timeline` slot | 005 reaction rows, 006 check-in row, 008 exercise rows | Today | Med | Each module renders its own rows. With several contributors, items aren't merged chronologically across modules, and each may render its own empty line. A shared merged timeline (sort by time across contributions) needs a contract before 005. | `TodayMeals.test.tsx` |
| Shared `ui/` additions (`AlertCard`, pickers, `QuantityInput`) | 005 reaction form, 006 check-in, 008 exercise | forms | Low | Shared a11y semantics (radiogroups, names that contain the visible label). | RTL tests; axe on `/log/meal/new` |
| `DateTimeField.withTime` | 005 `observedAt`, 008 `startedAt` | forms | Low | Additive option. The 001 DST "Yesterday" note still applies. | `DateTimeField.test.tsx` |

## Data impact
- **Existing user data affected?** None released. `foods`, `meals` and `alerts` were empty v1 tables.
- **Migration needed?** No index change and no Dexie bump. `relatedParentId` stays unindexed (v1 frozen), which is
  why `listForMeal` scans.
- **Export format changed?** The shapes of `tables.foods`, `tables.meals` and `tables.alerts` are now final for
  `exportVersion 1`. New golden file `src/test/fixtures/export/v1.json` (seed food, branded user food, hidden food,
  3-item meal with `as_is`, `other` plus `preparationOther`, `percentEaten`, `mlPerUnit`, and both rule alert kinds)
  must import forever. Its round trip is tested (`golden-v1-004.test.ts`).
- **For 007 export:**
  - Seed rows are exported (fixed ids).
  - `meta.seedVersion` is not exported.
  - Alerts are exported with their `message` snapshot, which can contain the user's own constraint text.
  - CSV: `foods.csv`, `meal_items.csv` (derived `fluid_ml`, `protein_g_eaten`, `stage_at_meal` via `stageAt`),
    `alerts.csv`.
  - `exportTables: ['foods','meals','alerts']` on the `meals` module documents ownership.
- **Permanent contracts introduced:**
  - Food tags, categories and preparation codes (`as_is` added).
  - The 52 seed UUIDs and `seedKey`s.
  - Alert `ruleId`s (`stage.npo_any_intake`, `stage.earliest_after_current`, `constraint.match`).
  - `dedupKey` formats `stage:<itemId>:<ruleId>` and `constraint:<itemId>`.
  - Message keys.
  - Draft ids `form:meal-new` and `form:meal-edit:<id>`.

## Required before merge
- **Blocking (this branch):** fix B-1, so that re-saving an existing or repeated meal keeps the picked food unless the
  user changed its name or brand. Add service tests for rename then update, and rename then repeat.
- **Recommended (this branch or early 005):**
  - SF-1: index-based `listForMeal`.
  - SF-2: the seed versus user-food duplicate guard.
  - A Today timeline ordering contract for multiple modules.
- **Before 005:** the `Reaction` schema must satisfy `EvidenceReaction`. The reaction delete cascade must use the same
  `softDelete(id, at)` pattern. Red-flag alerts reuse the inbox and `AlertCard`. Closing AC35 needs reactions.
- **Before 006:** close AC43 (the fluid auto-sum reflects meal and drink edits) using `fluidAutoMl` with the
  `fluidMlOverride` precedence.
- **Before 007:**
  - Round-trip `v1.json`.
  - Keep the parent and child `deletedAt` equal in merges.
  - Run `ensureSeeds` after import (already wired).
  - Report imported rows that fail validation.
  - Close AC34.
- **Before 010:** reuse `foodEvidence` and `indexLinkedReactions`, and share one sorted stage index.
- **Manual checks on a device:**
  - Log a meal in ≤ 4 taps, and a drink and a repeat in ≤ 3.
  - Offline logging.
  - Draft restore after the app is killed.
  - Fluids in fl oz versus ml settings.
  - VoiceOver and TalkBack on the item row pickers and the inline notes announcements.
  - Rename a food, then edit an old meal (B-1 regression).

## Recommended regression run
```
npm ci
npm run lint && npm run lint:copy && npm run typecheck
npm test                     # 159 files / 1,231 tests at 004 (includes two-year perf smoke runs)
npm run build
REQUIRE_DIST=1 npx vitest run scripts/check-sw.test.ts scripts/check-csp.test.ts scripts/check-bundle-urls.test.ts
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers npx playwright test --project=mobile-390 --project=mobile-360
```
Targeted subsets:
- Meals, foods and alerts: `npx vitest run src/application/meals src/application/foods src/application/alerts src/repositories/dexie src/domain/alerts src/domain/correlation src/domain/aggregates src/domain/meals src/domain/reference src/domain/schemas`.
- Export: `npx vitest run src/application/transfer`.
- UI: `npx vitest run src/features/meals src/features/foods src/features/alerts src/app/shell src/ui`.

E2E scenarios to keep green:
- `meal-log.spec`: tap counts, draft restore.
- `meal-offline.spec`.
- Axe on the meal, food and alert routes.
- The 001–003 suites, including `stage-change` and onboarding.

Results at review time (2026-10-26):

| Check | Result |
|---|---|
| lint | Pass |
| lint:copy | Pass |
| typecheck | Pass |
| test | 1,231/1,231 pass |
| build | Pass |
| Chromium E2E | 128/128 pass |
