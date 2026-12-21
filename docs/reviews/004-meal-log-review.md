# Code review — 004 Meal log

Date: 2026-10-26 · Reviewer: `code-reviewer` skill · Scope: `git diff main...HEAD` on `feat/004-meal-log`
(178 files, +13,131 / −174; 44 commits, phases 0 and A–E) · Intent: `docs/specs/004-meal-log.md`,
`docs/plans/004-meal-log-plan.md` · Criteria: `.claude/rules/*.md`

Each finding below was checked against the code, and B-1 was also reproduced with a throwaway Vitest probe (deleted,
not committed).

User decisions respected (not findings):
- Q-004-9: stored notes are trimmed to 600 chars (599 plus "…") in `toStoredMessage`.
- Q-004-10: constraints match as typed and in singular form.
- 004-E7: opening a meal's detail marks its notes read.

Intentionally open: AC5, AC34, AC35, AC43.

**Formatting-churn check (a963833).** I compared every file changed outside 004's own files against `main`, with and
without whitespace (`git diff -w`). No file is whitespace-only. The remaining edits in shared files are deliberate:
- tests switched to `buildMeal` because the Meal schema is now final;
- the `withTime` option in `DateTimeField`;
- `softDelete(id, at?)` in the base repository;
- `seedVersion` validation in the meta repository;
- the Today timeline slot, the Quick-add Repeat slot and `AddSheetTile.open(navigate)`;
- `exportTables` in the module types;
- the `liveRegion` option in `renderApp`;
- a duplicate `Window.__taps` declaration moved to `test/e2e/helpers.ts`.

No unintended changes remain.

## Verdict: Changes required

**Re-review (2026-10-26): Approve with nits.** The three fixes are verified, and no blocking findings remain.
- **B-1 (`eaa2778`):** my rename reproduction now keeps the food. I re-ran it as a throwaway test going through the
  real `formFromMeal`. After renaming "Milk" to "Whole milk", editing the old meal keeps the same `foodId`, creates no
  new "Milk", and leaves `useCount` at 1.
- **S-1 (`421b60d`):** `listForMeal(meal)` now uses `anyOf` on `[relatedType+relatedId]`. Update, delete and restore
  pass the stored, pre-change meal, so alerts of removed items and the restore cascade are still found.
- **S-2 (`8005958`, user decision a):** a "Water" created before seeding results in 51 seeds inserted and one live
  "Water", and a second run does nothing.

One note on S-2, which follows from the user decision: deleting that user food lets the seed row appear at the next
start.

Checks: `npm test` 160 files / 1,240 tests pass; build passes; Chromium E2E (mobile-390, mobile-360) 128/128. The
original findings below are kept for the record.

One blocking defect. A meal re-saved from its stored snapshot (edit, Log again, Repeat) re-links its items to a new
food after the original food was renamed or re-branded. This silently splits food evidence and usage. Everything else
is solid:
- `logMeal`, `updateMeal`, `deleteMeal` and `restoreMeal` each run in one transaction that reads the stage history and
  the profile inside it (the 003 review recommendation).
- `stageAt(eatenAt)` drives the stage notes, and the Alert snapshots `stageCode`.
- Alerts follow the meal's soft delete and restore with the same `deletedAt`.
- `localDate` and `foodIds` are derived only in the repository, also on `bulkUpsert`.
- The seed job matches the spec: fixed UUIDs, tombstones never resurrected, user edits win.
- Only explicit links count in exposures (D18).

### Check results
| Check | Result |
|---|---|
| `npm ci` | OK |
| `npm run lint` (ESLint + boundary fixtures) | Pass — 0 warnings; 20/20 boundary tests (Dexie appears only in `repositories/dexie/*`; `alerts-repository.ts` imports `Dexie.minKey/maxKey`) |
| `npm run lint:copy` | Pass — 19 `strings.ts` files scanned |
| `npm run typecheck` | Pass |
| `npm test` | Pass — 159 files, 1,231 tests, including the two-year performance smoke runs (meal save < 100 ms, evidence) |
| `npm run build` | Pass — `check-dist` OK, 47 hashed assets |
| Chromium E2E `--project=mobile-390 --project=mobile-360` | Pass — 128/128, including `meal-log.spec` (taps 4/3/3, draft restore after reload), `meal-offline.spec`, axe on meal, food and alert routes, and the expected-fail network-guard self-test |

### Blocking
1. **[src/application/meals/meal-service.ts:299-314 with src/features/meals/components/MealFormScreens.tsx:84 and
   src/domain/meals/repeat.ts:22] A renamed food is replaced by a new food when a stored meal is re-saved.**
   `resolveItems` keeps the picked `foodId` only if `picked.nameKey === normalizeName(draft.foodName)` and the brand
   keys match. Otherwise it calls `resolveOrCreate(draft.foodName, …)`. But the edit form (`formFromMeal` copies
   `meal.items`) and Repeat / Log again (`copyMealForRepeat`) fill `foodName` from the item's **stored snapshot**,
   which is the food's *old* name.
   **Failure (reproduced):**
   1. Log "Milk" (seed food).
   2. Rename it to "Whole milk" in `/progress/foods/:id/edit` (AC38).
   3. Edit only the notes of that old meal and Save.

   Result: a new food "Milk" is created (`useCount 1`), the item is re-linked to it, and "Whole milk" drops to
   `useCount 0`. Every "Log again" or "Repeat yesterday's …" of a pre-rename meal does the same. Food detail and
   evidence for the renamed food (n, linked reactions, by stage) silently lose those exposures. The user's tolerance
   status (AC33) stays on the renamed food while new logs go to the duplicate. The `/progress/foods` list shows a
   duplicate "Milk". The same happens when a brand is edited.
   **Fix:** keep the picked food when the item's name and brand are *unchanged from what the form loaded*, for
   example by carrying `snapshotName`/`snapshotBrand` or a `nameEdited` flag on `MealDraftItem`. Alternatively, have
   the form load items with the food's current `name` and `brand`. Re-resolve only when the user actually typed a
   different name or brand (AC15). Add a service test (rename, then update, then same `foodId`) and a repeat test.

### Should fix
1. **[src/repositories/dexie/alerts-repository.ts:180-190] `listForMeal` scans every `meal_item` alert ever stored**
   (the compound-index range `['meal_item', min]..['meal_item', max]` with a JS filter on `relatedParentId`). It runs
   on every meal detail open (`markMealNotesRead`, decision 004-E7), and on every edit, delete and restore. Over two
   years that is thousands of rows per open. The cost grows with history, not with the meal.
   **Fix:** query `where('[relatedType+relatedId]').anyOf(meal.items.map(i => ['meal_item', i.id]))` plus
   `['meal', mealId]`. Items removed by an earlier edit already had their alerts soft-deleted, and the restore
   cascade matches on `deletedAt`, so those rows are still found.
2. **[src/application/foods/food-seed-service.ts:70-74 with src/application/foods/food-service.ts:109-137] On first
   launch, a food can be created before the seeds are inserted, giving a duplicate.** Seeds are inserted by a
   reconcile job, 500 ms after `app.started`. A food created through `resolveOrCreate` before that (for example the
   user types "Water" on first launch, or the job failed and is retried on the next start) leaves two live foods with
   the same `nameKey` and no brand: the user's and the seed. Search then shows two "Water" rows, and `findLiveByKey`
   picks either one.
   **Fix:** before inserting a missing seed row, check `findLiveByKey(nameKey, '')`. If a live match exists, either
   attach the `seedKey` to it or skip the insert. Future seed versions that add rows need this too (see the impact
   report).

### Nits
- [src/application/meals/meal-service.ts:299-308] A picked food that is soft-deleted is kept even for a *new* meal.
  This happens, for example, when a draft restored after the food was deleted (AC40) still holds the old `foodId`.
  The new meal then references a tombstone. Consider keeping deleted foods only on `updateMeal` for items that already
  existed.
- [src/application/meals/meal-service.ts:162-207] Editing any field of an old meal re-runs the rules against the
  *current* stage history and profile, as B9 says. If the history was corrected since, notes are replaced, and the
  new ones are `unread`. That is correct per spec, but users may read it as "the app changed my notes". The meal
  detail could explain why.
- [src/domain/correlation/exposures.ts:81] `stageAt` sorts the stage list again for every exposure. That is cheap at
  today's sizes, but see the 003 impact note on a shared sorted stage index for 010.
- [src/features/meals/hooks/useMealDraft.ts:7] `form:meal-new` is shared by Meal and Drink mode. A half-entered meal
  is offered when the user opens Add → Drink. Consider `form:drink-new`.

### What's good
- **Transactions and events:** services read and write inside one unit of work. Events (`meal.saved|deleted|restored`
  with id and `localDate`, `food.toleranceChanged`) are emitted only after commit. `StorageFullError` keeps the
  draft (AC45).
- **Alert pipeline:** pure `stage-rules`, `constraint-match` and reviewed `messages` produce stable `dedupKey`s. The
  `diffAlerts` keep / remove / create logic preserves read status on unchanged notes. Constraint notes have no
  `stageCode`. `refinementStatus: 'not_applicable'` is set in v1. Stage-history changes never touch alerts (AC27).
- **Data model:** strict schemas with `mealSchemaAt(now)` (`eatenAt ≤ now + 5 min`). The `mlPerUnit` snapshot rules
  are implemented. Derived values are never taken from callers. Tolerance can only be changed by `setTolerance`, which
  supports Undo.
- **Seed catalog:** fixed UUIDs are tested (unique, v4). There are no invented nutrition values (privacy rule). Rows
  derived by exclusion are flagged in the spec.
- **Privacy, UX and a11y:** search text never reaches URLs or titles. `?repeat=` carries only a UUID. The calm
  save-error copy and the inline "You can still save" notes are in place. Axe passes on `/log/meal/new`, including the
  label-content-name fix. E2E checks tap counts (4/3/3) and offline logging.
- **Tests:** golden `v1.json` with a round trip; two-year performance smoke runs; tests for edit diffs and the delete
  and restore cascade.

## Follow-up (2026-10-26)
| Finding | Status | Commit | Tests (written first, seen failing) |
|---|---|---|---|
| B-1 renamed food re-linked on edit / Repeat / Log again | Fixed | `eaa2778` | `src/application/meals/meal-service.rename.test.ts` (edit after rename, re-brand, repeat after rename, a name the user changed still resolves as typed); `TodayMeals.test.tsx` "review B-1" (edit route and `?repeat=` after rename) |
| S-1 `listForMeal` scanned every `meal_item` alert | Fixed | `421b60d` | `alerts-repository.test.ts` (lookup by the meal's item ids; no collection filter) |
| S-2 user food created before first seeding duplicates a seed | Fixed — user decision 2026-10-26, option (a) | see below | `food-seed-service.test.ts` "user food created before the seeds" (seed skipped, user food untouched; a branded food doesn't block; a deleted user food no longer blocks) |

- **B-1:** items loaded from a stored meal (`formFromMeal`, Repeat / Log again) now carry `loadedName` /
  `loadedBrand` (the snapshot they were loaded with). `MealService.resolveItems` keeps the picked `foodId` when the item
  matches the food **or** its name and brand are unchanged from what was loaded. It still resolves or creates by
  name and brand (§B5, AC15) only when the user changed them. As before, the saved item snapshots the food's current
  name and brand. ADR-0007 is respected: history keeps its food id.
- **S-1:** `AlertsRepository.listForMeal(meal)` takes the meal (id and items) and queries
  `[relatedType+relatedId]` with `anyOf(['meal', id], ['meal_item', itemId]…)`. Callers already hold the meal:
  update, delete and restore use the stored meal, the timeline row and the meal detail use the loaded meal, and
  `AlertService.markMealNotesRead(meal)` is called with the meal the detail screen loads. Alerts of items removed by an
  earlier edit were soft-deleted by that edit; a restore matches the items present at delete time.
- **S-2 (user decision 2026-10-26, option a):** `FoodSeedService.ensureSeeds` skips inserting a missing seed row
  while a live user-created food has the same `nameKey` and no brand. The user's food keeps its settings and gets no
  `seedKey`. The check runs again on every seeding, so the seed is inserted once that user food is deleted. A branded
  user food doesn't block. Spec 004's seeding rule and Q-004-11 are updated.
- **Re-run (after S-2):** `lint`, `lint:copy`, `typecheck` clean; `npm test` 160 files / 1,240 tests; `build` OK;
  Chromium E2E `mobile-390` + `mobile-360` 128/128.
