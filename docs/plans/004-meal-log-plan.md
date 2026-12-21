# Plan — 004 Meal & drink log, food catalog, stage-check notes, food tolerance
Spec: docs/specs/004-meal-log.md · Branch: feat/004-meal-log · Release: v1 · Estimate: 8 sessions · Status: In review
Depends on: plans/specs 001 (scaffold, Dexie v1, base repository, drafts/`useDraft`, Snackbar/Undo, Sheet, registry, event bus, reconcile), 002 (profile constraints), 003 (stage history, `domain/diet/stage-at.ts#stageAt`)

## Approach
Build bottom-up so every commit stays green: finalize the Food/Meal/MealItem/Alert Zod schemas with the DM-004 changes
(all pre-release, so they land in Dexie v1 / `exportVersion 1` with no migration), then the pure domain pieces (name
normalization, quantity parsing, defaults, stage rule B7, constraint match B8, daily aggregates B11, food evidence B10)
with exhaustive unit tests. Repositories and the `FoodService` / `FoodSeedService` / `MealService` use cases come next;
`logMeal` runs foods + meal + alerts + usage counters in one transaction and emits `meal.saved` only after commit, and
`previewNotes` reuses the same pure functions so the inline note equals the stored Alert. UI is sliced as: meal form →
item row → inline notes → repeat/log-again → Today tiles/timeline/meal detail/alerts inbox → Foods list/detail/edit. E2E
tap-count, draft, offline and perf checks, the 004 rows of the golden v1 export fixture, and docs finish the slice.
Touches `src/domain/schemas` and the export format, so A1, A3, C3 and E4 are flagged high-risk.

## Progress
| Phase | Tasks | Done |
|---|---|---|
| A — Schemas, vocabularies & seed catalog | 3 | 3 |
| B — Pure domain logic | 6 | 6 |
| C — Repositories & application services | 8 | 8 |
| D — Meal logging hooks & UI | 8 | 8 |
| E — Foods screens, E2E, fixtures & docs | 7 | 7 |

## Phase A — Schemas, vocabularies & seed catalog
Goal: entity shapes and reference content for meals/foods/alerts are final for v1 · Exit criteria: `npm run typecheck && npm test -- src/domain/schemas src/domain/reference` green; every seed row parses through `FoodSchema`; factories build valid Food/Meal/Alert.
- [x] 004-A1 — Finalize Food, Meal/MealItem, Alert schemas (high-risk: export format)
  - Files: `src/domain/schemas/food.ts`, `src/domain/schemas/meal.ts`, `src/domain/schemas/alert.ts`, `src/test/factories/{food,meal,alert}.ts`
  - Do: Implement DATA_MODEL §3.4–3.6, §3.12 plus DM-004-1..4: `Food.hiddenAt?`, `Food.mlPerUnit?` (>0, ≤2000, only for `defaultUnit ∈ {piece,serving,bites,sips}`), `MealItem.mlPerUnit?` (same bounds), preparation `as_is`; B2 validation (1–30 items, `quantity` >0 ≤10,000, `percentEaten` int 0–100, `preparationOther` required iff `other` and ≤60 chars, `proteinG`/`fiberG` ≥0, notes ≤2,000, names ≤120, brand ≤80). `eatenAt ≤ now + 5 min` as a schema factory taking `now` from the Clock. Alert schema incl. `refinementStatus`, `dedupKey`, `messageKey/messageParams`, `message` ≤600, refinement `source='static' ⇔ kind='red_flag'` (invariant 6). Entity types via `z.infer`.
  - Tests: unit — valid/invalid cases per rule; `other` without text rejected; `mlPerUnit` on volume default unit rejected; factories parse through schemas.
  - Satisfies: AC11, AC13, AC17
  - Note: `src/domain/reference/preparations.ts` is created here with the 9 codes only (MealItem `preparation` is required and needs `as_is`); A2 completes the vocabularies. Until A2, `Food.category`/`tags` are validated as generic codes; A2 tightens them to the DM-004-5/6 lists.
  - Note: `MealItem.mlPerUnit` is also limited to count units (piece/serving/bites/sips), mirroring `Food.mlPerUnit` — DM-004-3 snapshots it only for a non-volume default unit, which can only be a count unit. Invariant 6's AI half (`supersedesId`/`aiModel`) is left to spec 011.
  - Note: existing tests that wrote placeholder meal rows were updated mechanically: `base-repository.test.ts` uses a common-fields row schema on the `meals` table; `envelope-builder`, `recovery` and `RecoveryScreen` tests seed a valid meal via `buildMeal`.
- [x] 004-A2 — Reference vocabularies (preparations, categories, tags, constraint tags)
  - Files: `src/domain/reference/preparations.ts`, `food-categories.ts`, `food-tags.ts`, `constraint-tags.ts`, `src/features/meals/strings.ts`, `src/features/foods/strings.ts`
  - Do: Codes from DM-004-4/5/6 (9 preparations with `as_is` first; 13 categories; 22 tags; `custom:<slug>` allowed for tags), `CONSTRAINT_TAGS` table from B8; labels only in feature `strings.ts` (ADR-0013).
  - Tests: unit — code lists exact; `FoodSchema` rejects unknown tag codes; every code has a label string.
  - Satisfies: AC10, AC22, AC23
  - Note: the spec/UX give no category or tag labels; plain English labels were used (e.g. "Broth & soup", "Tree nut", "High fiber"); preparation labels follow the UX chips plus "As is". `custom:<slug>` slug = lowercase letters/digits, words joined by `_` or `-`. Label-coverage tests live beside the feature `strings.ts` (no domain → feature import); code-list tests in `src/domain/reference/food-vocabularies.test.ts`.
- [x] 004-A3 — Seed food catalog with fixed UUIDs (high-risk: export format / merge identity)
  - Files: `src/domain/reference/seed-foods.ts`, `src/domain/reference/seed-foods.test.ts`
  - Do: `SEED_VERSION = 1`, the 52 rows of §Data "Seed catalog" with fixed UUID per `seedKey` (DM-004-7), `earliestStage`, tags, defaults, `isFluidDefault`; no protein/fiber/ml values; `previousSeedValues` map (empty for v1) for B-seeding.
  - Tests: unit — 52 rows; ids unique, valid UUID v4 and snapshot-locked; each row parses as Food; no nutrition fields; tags/categories in vocabularies.
  - Satisfies: AC16, AC22, DM-004-7
  - Note: the 52 fixed UUIDs were generated once with `crypto.randomUUID()` and are locked in `seed-foods.test.ts`. Rows carry no `nameKey` (derived at seeding, B1/C3); the parse test uses a stand-in key. `SEED_ROW_DEFAULTS` (`not_tried`, not favourite, `useCount` 0) holds the spec's "all seed rows" values for first insert; `PREVIOUS_SEED_VALUES` is keyed by seed version, then `seedKey` (empty for v1). Row data was cross-checked mechanically against the spec table (0 mismatches).
  - Note: Phase A exit verified 2026-10-25 — `npm run typecheck` clean; `npm test -- src/domain/schemas src/domain/reference` 11 files / 148 tests green; every seed row parses through `FoodSchema`; `buildFood`/`buildMeal`/`buildAlert` parse through the schemas. Full suite 119 files / 878 tests, `npm run lint`, `npm run lint:copy` green. No spec AC is fully met by Phase A alone (each listed AC also needs B–D work), so none is ticked yet.

## Phase B — Pure domain logic
Goal: all rules of B1–B12 exist as pure, tested functions · Exit criteria: unit tests T1, T8, T14, T17, T20, T30, T33 pass; domain perf smoke for `foodEvidence` (< 50 ms, ×3 CI) on the two-year dataset passes; lint boundary rules clean.
- [x] 004-B1 — Name normalization, quantity parsing, unit conversion
  - Files: `src/domain/foods/normalize.ts`, `src/domain/units/convert.ts` (+ tests)
  - Do: `normalizeName` (NFKD, lowercase, strip diacritics/punctuation, collapse spaces), `singular` (strip one trailing "s" when length > 3), `parseQuantity` ("1/2", "1.5", "¾", "½", "¼" → number; 0, negative, > 10,000, non-numeric → null), `toMl` (cup 240, tbsp 15, tsp 5, fl_oz 29.5735, ml 1; `oz`/count units → null).
  - Tests: unit T8 (case, diacritics, punctuation, "Chicken Broth, clear" ≡ "chicken broth clear"), T14 (all listed inputs), `toMl` per unit.
  - Satisfies: AC7, AC13, AC42
  - Note: Punctuation is read literally as "strip": `\p{P}`/`\p{S}` characters are removed, not replaced by a space ("Pulp-free" → "pulpfree", "smooth/strained" → "smoothstrained"); this fixes `nameKey` for stored rows. `parseQuantity` accepts decimals, `a/b` and the single glyphs ¼ ½ ¾ only (no mixed numbers such as "1 1/2" or comma decimals).
- [x] 004-B2 — Meal defaults, item defaults, unit chips, repeat copy
  - Files: `src/domain/meals/default-meal-type.ts`, `src/domain/meals/item-defaults.ts`, `src/domain/meals/unit-chips.ts`, `src/domain/meals/repeat.ts` (+ tests)
  - Do: `defaultMealType(localTime)` per B1 table; `itemDefaults(food, lastItem?, {drinkMode})` per B3 (copy last-used prep/qty/unit/brand/%/isFluid, else food defaults, `defaultQuantity ?? 1`, drink mode forces `isFluid`; never protein/fiber); `unitChips(foodUsage, globalUsage)` top 4 + stepper step per unit (B4); `copyMealForRepeat(source, ids, now)` per B12 (new item ids, all item fields, `mealType` from source, notes dropped); `repeatCandidate(meals, today, mealType)` (latest live meal on today−1 with that type).
  - Tests: unit T1 boundaries (04:59/05:00/10:29/10:30/14:29/14:30/16:59/17:00/20:59/21:00); B3 with/without history; drink mode; unit step table; repeat ids differ and fields equal.
  - Satisfies: AC1, AC2, AC3, AC4, AC9, AC10
  - Note: `defaultMealType` takes the local time as `HH:mm` (24 h). `itemDefaults` without history also keeps `food.brand` (a branded food is its own row, so this equals what the history branch copies); drink mode forces `isFluid = true` in both branches (AC9 "new items default `isFluid = true`"). `unitChips` takes per-unit usage counts; when the food has fewer than 4 used units, the rest come from global usage, then canonical unit order. `copyMealForRepeat` takes a structural `{ uuid() }` id source (domain cannot import application ports).
- [x] 004-B3 — Stage-check rule (B7)
  - Files: `src/domain/alerts/stage-rules.ts` (+ test)
  - Do: `rulesStageCheck({food, preparation, stage})` → `none | typical | unknown | not_typical` with `ruleId` `stage.npo_any_intake` / `stage.earliest_after_current`, params `{stageName, foodName, earliestStageName}`, `stageCode`; pureed/fried modifiers (Q-004-3 proposal); linear order (Q-004-4).
  - Tests: unit T17 — 7×7 stage × earliestStage table, NPO for any food incl. water, unknown earliestStage, no stage, pureed and fried modifiers; backdated input uses the passed stage (caller supplies `stageAt(eatenAt)`).
  - Satisfies: AC16, AC19, AC20, AC21, AC24
  - Note: Stage names in `params` are the UX §3.5 short names ("Full liquid", "Soft foods", "Regular"), held in `STAGE_MESSAGE_NAMES` in `stage-rules.ts` (domain cannot import feature strings) and checked against `features/diet-stages/strings.ts` by a test-only import, like the 003 content test. The NPO outcome carries `params: {}` (its message has no placeholders). Message keys follow §B9 (`stage.npo`, `stage.not_typical`), as the plan Risks require.
- [x] 004-B4 — Constraint match (B8) and reviewed note messages
  - Files: `src/domain/alerts/constraint-match.ts`, `src/domain/alerts/messages.ts` (+ tests)
  - Do: `matchConstraints(food, {allergies, intolerances, preferences})` steps 1–3 (preferences use steps 1–2 only), grouped by list, original casing kept; `renderAlertMessage(key, params)` for `stage.not_typical`, `stage.npo`, `constraint.match` (one sentence per list, max 3 named then "and others"); inline suffix " You can still save — it's kept as a note." added only by an `inline` option.
  - Tests: unit T20 — tag map, direct tag, whole-word name match ("peanuts" vs "Peanut butter toast"), plural, preference name match ignored, empty profile → none; exact strings of AC16/AC19/AC22/AC23; banned-word scan (`should`, `safe`, `unsafe`, `avoid`).
  - Satisfies: AC16, AC19, AC22, AC23
  - Note: `constraint.match` params: `constraints` = all matched entries joined with ", " (AC22 → "lactose"), plus one pre-joined phrase per matched list (`allergies`/`intolerances`/`preferences`), built by `constraintMessageParams`; the renderer needs the list to choose "as an allergy / intolerance / preference". "Joined with and" is read as the English list form "a, b and c", ">3 → a, b, c and others"; the sentence keeps the spec's singular "as an allergy" even with several names. Constraints are shown as stored (suggestion codes are lowercase words, so AC22 shows "lactose").
  - Note: Literal B8 side effects, recorded for review: a constraint ending in "s" that equals a plural tag ("seeds") is singularized first and misses the `seeds` tag; with three lists each holding ≥ 3 matched 60-char entries the rendered note is 671 chars, above the 600-char `Alert.message` limit (open question for 004-C5, which stores the alert).
  - Note: user decision 2026-10-25 (Q2 = a): each constraint is tried as typed **and** in its singular form, so "seeds" now matches the `seeds` tag (fix commit `fix(004-B4)`, failing test first). User decision 2026-10-25 (Q1 = a): a note longer than 600 chars is trimmed when the alert is created — implemented in 004-C5.
- [x] 004-B5 — Derived daily aggregates (B11)
  - Files: `src/domain/aggregates/daily-aggregates.ts` (+ test)
  - Do: `itemFluidMl` (volume units via `toMl`, else `mlPerUnit`, else 0 + `notCounted`; `oz` mass → notCounted; × `percentEaten ?? 100`/100), `mealsCount`, `fluidAutoMl` (+ contributing item count N), `proteinG`/`fiberG` with `derivedProtein` only when `item.unit === food.defaultUnit`, `buildDailyAggregate(localDate, meals, foodsById, dailyHealth?)`; display rounding helpers (10 ml / 0.5 fl oz) separate from computation.
  - Tests: unit T33 — all units, `mlPerUnit`, `oz`, percentEaten, drinks excluded from meal count, 0 % item excluded; AC42 numbers (8 fl oz × ½ → 118 ml; ice pop → 0 + notCounted); AC14 derived protein 2 × 6 = 12 vs override 10.
  - Satisfies: AC14, AC41, AC42, AC43
  - Note: Signatures take the meals plus the `localDate` (`mealsCount(meals, day)`, `fluidAutoMl(meals, day)` → `{ml, contributingItems, notCountedItems}`, `nutrientG(meals, day, foodsById, protein|fiber)`); `buildDailyAggregate` also returns `fluidMl` = live `fluidMlOverride ?? fluidAutoMl`. The "not counted" flag is decided before `percentEaten` (a 0 % ice pop is still listed as not counted). AC42 "118 ml" is the computed 118.29 ml rounded to a whole ml; the separate display helpers round to 10 ml / 0.5 fl oz as §B11 says (→ 120 ml).
- [x] 004-B6 — Food evidence / exposures (B10)
  - Files: `src/domain/correlation/exposures.ts` (+ test, + perf smoke in `src/test/perf/`)
  - Do: `isFollowedBy(meal, reactionsByMealId)` (explicit links only; `notFoodRelated` never counts; deleted meals/reactions ignored), `foodEvidence(foodId, meals, reactions, stageEntries)` → `{n, lastEatenAt, linked[], byStage[]}` (exposure = live meal with an item of the food and `percentEaten` absent or > 0, one per meal; stage via `stageAt(eatenAt)`).
  - Tests: unit T30 — AC35 fixture (10 meals, one at 0 %, 2 linked, 1 followed only by a not-food-related reaction in 6 h → n 9, k 2), deleted meal/reaction ignored, by-stage counts; perf < 50 ms on two-year dataset (×3 CI).
  - Satisfies: AC35
  - Note: Reactions are typed structurally (`EvidenceReaction`: `id`, `mealIds`, `notFoodRelated`, `deletedAt?`) because `ReactionSchema` is still the spec 005 stub. `foodEvidence` follows the plan signature (no `windowMin`: timing attribution was removed by D18); `linked` is newest first and `byStage` is in stage order with `none` last, only stages with exposures. The two-year generator now fills `foods` (52 seeds + synthetic) and `meals` (5,000 meals / 10,000 items, parsed through the schemas) via `src/test/generators/meal-dataset.ts`; reaction links for the perf test are built in the test. Perf budget = 50 ms, ×3 when `CI` is set; measured ≈ 10–25 ms incl. warm-up here.
  - Note: Phase B exit verified 2026-10-25 — T1 (`default-meal-type`), T8 (`foods/normalize`), T14 (`units/convert`), T17 (`stage-rules`), T20 (`constraint-match` + `messages`), T30 (`exposures`), T33 (`daily-aggregates`) green; `src/test/perf/food-evidence.test.ts` < 50 ms; `npm run lint` (incl. boundary rules), `lint:copy`, `typecheck` clean; full suite 131 files / 1,029 tests green. No spec AC is fully met by Phase B alone (each also needs C–E), so none is ticked.

## Phase C — Repositories & application services
Goal: meals, foods and stage/constraint alerts are written atomically through services · Exit criteria: repository integration tests (fake-indexeddb) and service tests T6, T9, T16, T18, T19, T21–T24, T26, T28, T29, T34, T36, T37 pass; `logMeal` save < 100 ms ×3 CI on the two-year dataset; events fire only after commit.
- [x] 004-C1 — FoodsRepository
  - Files: `src/repositories/types.ts`, `src/repositories/dexie/foods-repository.ts` (+ test)
  - Do: `findLiveByKey(nameKey, brandKey)`, `listRecent(limit)` (live, non-hidden, `lastUsedAt` desc), `listFavorites()`, `listAllLive()` (non-hidden), `getBySeedKey(key, {includeDeleted})`; built on the 001 base repository (metadata + change log).
  - Tests: integration T25 (repo part) — recents order/limit 12, hidden and deleted excluded, favorites, seed lookup incl. deleted.
  - Satisfies: AC28, AC29, AC30
  - Note: "Live" = not soft-deleted; `findLiveByKey` includes hidden foods (B5 un-hides them), while `listRecent`/`listFavorites`/`listAllLive` exclude hidden ones. `listRecent` reads the `lastUsedAt` index, so never-used foods are never recent. Wiring into `AppServices` happens with the first service that needs it (C3).
- [x] 004-C2 — MealsRepository and AlertsRepository
  - Files: `src/repositories/dexie/meals-repository.ts`, `src/repositories/dexie/alerts-repository.ts` (+ tests)
  - Do: Meals: `listByLocalDate`, `listBetween(from,to)` on `eatenAt`, `listByFood(foodId)` via `*foodIds`; base write path derives `foodIds` and `localDate` (domain functions) and never accepts them from callers. Alerts: `listForRelated(type, id)` on `[relatedType+relatedId]`, `listUnread()`, `listForMeal(mealId)` (items via `relatedParentId`).
  - Tests: integration T9 (repo part) — `foodIds` distinct, `localDate` from `eatenAt`+`tz` incl. 23:50 and DST fixtures; soft-deleted rows excluded by default.
  - Satisfies: AC8
  - Note: The derivation functions live in a new `src/domain/meals/derive.ts` (`mealFoodIds`, `mealLocalDate` over `localDateOf`). `put` takes `MealWriteInput` (derived fields optional and ignored); the tz used is the given one, else the stored one, else the clock's. `bulkUpsert` (import) also recomputes both. `listForMeal` scans the `meal_item` range of `[relatedType+relatedId]` and filters on `relatedParentId`, because that field has no index and Dexie v1 is frozen.
- [x] 004-C3 — FoodSeedService.ensureSeeds + reconcile registration (high-risk: writes `foods`/`meta`)
  - Files: `src/application/foods/food-seed-service.ts`, `src/app/modules.ts` (reconcile job on `app.started`, `import.completed`) (+ test)
  - Do: Per seed row lookup by `seedKey` incl. soft-deleted; insert missing with fixed id; on `meta.seedVersion < SEED_VERSION` overwrite a field only if it still equals the previous seed value; never resurrect deleted seeds; never touch `tolerance`, `isFavorite`, `hiddenAt`, `useCount`, `lastUsedAt`; then set `meta.seedVersion`.
  - Tests: service T37 — fresh insert (52 rows, fixed ids), idempotent second run, user edit preserved on simulated seed bump, deleted seed not resurrected, tolerance untouched (part of T29).
  - Satisfies: AC34, DM-004-7
  - Note: The reconcile job `meals.ensureSeeds` (module `meals`, triggers `app.started` and `import.completed`) is registered in `src/app/services.ts`, beside the existing `diet.repairHistory` job, not in `app/modules.ts`: `ModuleDefinition` has no reconcile-job contribution and the composition root is where jobs get their service. `AppServices` gains `repos.foods` and `services.foodSeeds`; `meta.seedVersion` is typed (`FoodMetaValues`, integer ≥ 1). The seed catalog is injectable (`SeedCatalog`) to simulate a bump; on a bump the previous values come from `PREVIOUS_SEED_VALUES[meta.seedVersion]`, so a missing entry means no overwrite. Rows missing entirely (e.g. after a replace import) are re-inserted on every run.
- [x] 004-C4 — FoodService.resolveOrCreate, favorite, hide
  - Files: `src/application/foods/food-service.ts` (+ test)
  - Do: B5 resolution inside the caller's transaction: match live food by (`nameKey`, `brandKey`), un-hide hidden match, else create (`tolerance: 'not_tried'`, no `earliestStage`/`seedKey`) copying `category`, `tags`, `defaultUnit`, `isFluidDefault`, `earliestStage` from the unbranded live food with same `nameKey` (AC15), else `tags: []`, `defaultUnit` = item unit, `isFluidDefault` = item `isFluid`; `setFavorite(id, on)`, `hide(id)`.
  - Tests: service T16 (branded create copies template; existing branded reused), T8 (exact match reuses, no duplicate), hidden food re-added → `hiddenAt` cleared, favorite toggle.
  - Satisfies: AC5, AC7, AC15, AC29, AC30
  - Note: `resolveOrCreate(name, brand, fallback)` is async (it reads and writes inside the caller's unit of work) and returns `{ food, created }`; `fallback` = the item's `{ unit, isFluid }` for a new food without an unbranded template. A template is looked up only for a branded name; `defaultQuantity`/`defaultPreparation`/nutrition are not copied (not in §B5). A blank brand means no brand. `hide(id)` stamps `hiddenAt` from the injected clock. `AppServices.services.foods` added.
- [x] 004-C5 — MealService.logMeal and previewNotes
  - Files: `src/application/meals/meal-service.ts`, `src/application/meals/build-notes.ts` (+ tests, + perf in `src/test/perf/`)
  - Do: One tx over `foods, meals, alerts, changes`: resolve foods → build meal (derive `localDate`, `foodIds`, snapshot `mlPerUnit` when unit = food default non-volume unit) → `MealSchema.parse` → per item `rulesStageCheck` with `stageAt(eatenAt)` and `matchConstraints` with profile → one Alert per (item, rule) with fields of AC17 (`refinementStatus: 'not_applicable'`, `dedupKey` per B9, rendered `message` without suffix, `stageCode`) → put → `lastUsedAt` = save time, `useCount` +1 per distinct food → commit → emit `meal.saved {id, localDate}`. `previewNotes(draft)` calls the same `build-notes.ts`. Write failures (incl. `StorageFullError`) reject without logging data.
  - Tests: service T6 (new food + meal in one tx; injected abort leaves neither), T18 (alert fields exactly), T19 (removed item → no alert), NPO alert, constraint alert independent of stage, T21 (backdated across history boundary on DST fixture), T29 (logMeal never changes tolerance), event after commit / none on abort, T36 service part; perf T9 save < 100 ms ×3.
  - Satisfies: AC5, AC6, AC8, AC17, AC18, AC19, AC22, AC24, AC31, AC34, AC45
  - Note: User decision 2026-10-25 (Q-004-9 = a): stored notes are trimmed to 600 chars when created — `toStoredMessage` in `domain/alerts/messages.ts` (cut to 599 chars + "…"), applied in `build-notes.ts`, so preview and stored text stay equal.
  - Note: The transaction also lists `dietStageEntries` and `profile` (read in the same tx, as review 003 asks). `MealDraft` items carry an optional `id` and `foodId`; a picked food is kept only while its `nameKey` and brand still match the item (a deleted food on an old meal is kept), otherwise §B5 resolves/creates — so typing a brand links the branded food (AC15). Snapshots `foodName`/`brand` come from the resolved food. `previewNotes(draft, { foods, stageEntries, profile })` is synchronous and takes the data the caller already holds; a draft item without food data is treated as a new food without template (`tags: []`, no stage). Constraint alerts carry no `stageCode` (AC17 lists it for stage notes only). `AppServices` gains `repos.meals`, `repos.alerts`, `services.meals`.
  - Note: Perf T9: `src/test/perf/meal-save.test.ts` (3 items incl. a new food, stage + constraint rules, two-year dataset in fake-indexeddb) < 100 ms (×3 in CI); the whole test (warm-up save + timed save) takes 60–70 ms here. The generator now derives seed `nameKey`s with `normalizeName`.
- [x] 004-C6 — MealService.updateMeal with alert diff and usage deltas
  - Files: `src/application/meals/meal-service.ts`, `src/application/meals/alert-diff.ts` (+ tests)
  - Do: Re-run B7/B8 per item; diff against live alerts for the meal: same `dedupKey` + same `messageParams` → untouched; outcome gone / item removed → soft-delete; changed params → soft-delete old + create new `unread`. `useCount` +1 for added foods, −1 (min 0) for removed; recompute `localDate` on `eatenAt` change; emit `meal.saved`.
  - Tests: service T22 (keep / soft-delete / replace incl. read status preserved), T26 edit part, T34 (snapshot diff: no `fluid*`/`mealCount` field written anywhere).
  - Satisfies: AC25, AC31, AC43
  - Note: Only live rule stage notes (`source: rules`, `kind: stage_note`) take part in the diff; param equality ignores key order. On edit, `lastUsedAt` is set only for **added** foods (AC31 states counts for edits; the "save time" clause is applied to the foods the edit adds), removed foods get `useCount − 1` (min 0) with `lastUsedAt` untouched. A changed `eatenAt` takes the device zone; an unchanged one keeps the stored `tz`. The result's `alerts` = kept + newly created live alerts.
- [x] 004-C7 — MealService.deleteMeal / restoreMeal cascade
  - Files: `src/application/meals/meal-service.ts` (+ tests)
  - Do: Soft-delete meal and its live alerts (items via `relatedParentId`) with identical `deletedAt` in one tx; restore exactly those; `useCount` −1/+1 per distinct food; emit `meal.deleted`/`meal.restored`. Confirm no handler touches alerts on `dietStage.changed`.
  - Tests: service T23 (cascade + change-log rows + undo), T26 delete/restore part, T24 (`dietStage.changed` leaves alerts untouched).
  - Satisfies: AC26, AC27, AC31
  - Note: `Repository.softDelete(id, at?)` gained an optional timestamp (base repository, additive) so the meal and its alerts share one `deletedAt` even with a real clock (tested with a clock that moves inside the transaction); `updatedAt` and the change row still use now. `restoreMeal` restores exactly the alerts carrying the meal's `deletedAt` (alerts removed earlier by an edit stay deleted) and is a no-op (no event) for a live meal. No handler is registered on `dietStage.changed` for alerts; T24 checks advance, regress and entry delete leave every alert row byte-identical.
- [x] 004-C8 — FoodService.setTolerance, update, deleteIfUnused
  - Files: `src/application/foods/food-service.ts` (+ tests)
  - Do: `setTolerance` saves `tolerance` + `toleranceUpdatedAt`, returns previous pair for Undo, emits `food.toleranceChanged` after commit; `update(id, patch)` validates and refuses (`nameKey`, brand) collision with another live food ("You already have a food called <name>."), recomputes `nameKey`; `deleteIfUnused` only when `useCount = 0` and no meal item (live or deleted) references it.
  - Tests: service T28 (set + undo restore; event after commit), T29 (only `setTolerance` changes tolerance — import path asserted in 007), T32 service part (rename collision; delete refused when referenced by a deleted meal).
  - Satisfies: AC33, AC34, AC38, AC39, AC40
  - Note: Reviewed after the interruption: the uncommitted `food-service.ts`/`services.ts` changes matched this task and were kept. `FoodService` now also takes `meals` and `events`. `setTolerance` returns `{ previous, undo() }` — Undo writes the previous pair back exactly (removing `toleranceUpdatedAt` when it was absent) and emits `food.toleranceChanged` again, keeping every tolerance write inside `setTolerance`. `update(id, patch)` takes `FoodEdit` (omitted = unchanged, `null` = cleared; `tolerance` is not an editable field and is ignored if passed); a clash throws `FoodNameTakenError` carrying the name for the UI copy (E3). `deleteIfUnused` throws `FoodInUseError` when used and returns `{ undo() }`. T29 covers update, favorite, hide, seeding and meal save; the import path is asserted in 007 as planned.
  - Note: Phase C exit verified 2026-10-26 — repository integration tests (foods, meals, alerts) and service tests T6, T9, T16, T18, T19, T21–T24, T26, T28, T29, T34, T36, T37 green; `logMeal` perf smoke < 100 ms on the two-year dataset; event-after-commit and no-event-on-failure asserted for `meal.*` and `food.toleranceChanged`. Full suite 143 files / 1,127 tests, `lint`, `lint:copy`, `typecheck` green. ACs ticked in the spec: AC27 and AC31 (purely data behavior, fully verified at service level); the others in C also need D/E UI or 007/009.

## Phase D — Meal logging hooks & UI
Goal: the meal/drink form, Today tiles/timeline, meal detail and alerts inbox work end to end · Exit criteria: RTL tests T2, T7, T10–T13, T15, T19, T25, T36 pass (queried by role/label); axe clean on `/log/meal/new`; search < 30 ms per keystroke on 600 foods.
- [x] 004-D1 — Hooks: food search, recents/favorites, item notes, meal draft
  - Files: `src/features/meals/hooks/useFoodSearch.ts`, `useRecentFoods.ts`, `useItemNotes.ts`, `useMealDraft.ts` (+ tests)
  - Do: `useFoodSearch` — in-memory list from `listAllLive` via `useLiveQuery`, prefix > word-prefix ranking, then `useCount`, `lastUsedAt`, max 30, `showAddRow` false on exact `nameKey` (no brand) match; search text never in URL/history/title/logs. `useRecentFoods` (12, drink mode filters `isFluidDefault`), favorites. `useItemNotes` wraps `previewNotes`. `useMealDraft` on `useDraft('form:meal-new' | 'form:meal-edit:<id>')`.
  - Tests: hook tests — ranking, exact match hides "+ Add" (T8 RTL part), perf < 30 ms on 600 foods, draft write/restore.
  - Satisfies: AC7, AC28, AC44
  - Note: Ranking is a pure `searchFoods` (exported for tests) with A–Z as a final deterministic tiebreak after `lastUsedAt` (equal-score foods otherwise came back in insertion order). Search perf is asserted on the pure function over 600 generated foods (< 30 ms per keystroke, ×3 in CI). `useRecentFoods` returns `{ recent, favorites, loaded }`; drink mode reads all used foods and keeps the first 12 fluids; favorites are A–Z and not filtered by drink mode (AC9 names Recent only). `useMealDraft` defines the form state (`MealFormState`/`MealFormItem`, incl. `mealTypeTouched`, `drinkMode`, typed `quantityText`). `useItemNotes` resolves each item's food like the save does (picked food → exact name+brand → unbranded template for a new brand → new food) and checks an item that has no preparation yet without a preparation modifier, so its note shows as soon as it is added (AC16).
- [x] 004-D2 — MealForm shell (`/log/meal/new`, `?type=drink`, edit route)
  - Files: `src/features/meals/components/MealForm.tsx`, `MealFormHeader.tsx`, `src/features/meals/routes.tsx`, `src/features/meals/index.ts` (+ tests)
  - Do: Header with meal-type select (re-defaults on time change until touched; drink mode forces Drink, title "Log drink") and `DateTimeField` ("Now · 12:40 PM"); StickySaveBar with disabled reason ("Add at least one food", first item error); Cancel → Discard/Keep (discard deletes draft; no Food is ever written before save); "Continue your meal from <time>?" prompt; calm save-error banner keeping the draft; SR announcements ("Lunch saved. 1 note saved.").
  - Tests: RTL T2 (defaults at 12:40 → Lunch, reason), T10 (drink mode), T7 (discard → no Food), T36 (write failure banner, draft kept, console spy sees no data).
  - Satisfies: AC1, AC6, AC9, AC12, AC44, AC45
  - Note: Extra files: `MealFormScreens.tsx` (route screens for new/`?type=drink` and `/log/meal/:mealId/edit`), `meal-form-state.ts` (pure defaults, item validation, `toMealDraft`), `MealDraftOffer.tsx`. The edit route is wired here (saves via `updateMeal`, "Save changes", title "Edit <type>"); D7 adds its entry points and tests. Until D3/D4 the form lists items with name + remove only.
  - Note: Save bar: disabled with "Add at least one food" when empty; with items it stays enabled, and a refused Save (item problem) shows the first item problem as the reason and keeps Save disabled until fixed — this satisfies both "Save bar shows the first item error" and AC12 "When I tap Save, Then save is refused with the inline reason" (D4 adds the per-item inline error and focus). Cancel with content → sheet "Keep this as a draft?": its close control is "Keep draft" (Esc/scrim also keep the draft and leave), "Discard" deletes the draft; an untouched form just leaves. A new-meal form writes a draft only once it has content. Back navigation returns to the previous screen, or Today when the form was the first page.
  - Note: `ui/DateTimeField` gained an optional `withTime` prop for "Now · 12:40 PM" (AC1); default off, other forms unchanged. After save the result is announced ("Lunch saved. 1 note saved.") through the live region; the Today snackbar/highlight of UX F3 is not part of this task. `renderApp` (test util) gained an opt-in `liveRegion` option; mounting the live region by default broke existing `role=status` queries.
- [x] 004-D3 — FoodSearch, RecentChips, Favorites, add-new-food
  - Files: `src/features/meals/components/FoodSearch.tsx`, `RecentChips.tsx`, `FoodChipMenu.tsx` (+ tests)
  - Do: Recent (12, two lines + "+ N more"), Favorites ★, chip ⋯ (Add to favorites / Hide from recents); tapping a chip adds one item with `itemDefaults`; "+ Add “<text>” as a new food" row (hidden on exact match); 30-item limit disables adding with "A meal can have up to 30 items."
  - Tests: RTL T25 (UI part: order, "+ N more", hide removes chip, star), chip adds one item with last-used values, exact-name row suppression.
  - Satisfies: AC2, AC5, AC7, AC28, AC29, AC30
  - Note: Extra files: `useAddFood.ts` (adds an item from a food with §B3 last-used values, or from typed text) and `MealItems.tsx` (search + chips + item list, rendered by `MealForm`, which gained a functional `update` so quick successive chip taps never overwrite each other). "Two lines + N more" is implemented as the first 6 chips then "+ N more" (≈ two lines at 390 px). A typed new food is added with no preparation (the user picks one, AC12), quantity 1 and unit `serving` (`fl_oz` in drink mode) — §B3 defines defaults only for catalog foods. The chip ⋯ menu is a sheet with Add to / Remove from favorites and Hide from recents (UX's "View food" is not in this task). Each add is announced ("White rice added. 1 item.", UX §8).
- [x] 004-D4 — ItemRow: PrepPicker, QuantityInput, UnitPicker, PercentEaten, More details
  - Files: `src/features/meals/components/ItemRow.tsx`, `src/ui/PrepPicker.tsx`, `src/ui/QuantityInput.tsx`, `src/ui/UnitPicker.tsx`, `src/ui/PercentEatenPicker.tsx` (+ tests)
  - Do: 9 prep chips ("As is" first, "Other" reveals text ≤60); stepper with B4 steps, quick chips ¼ ½ 1 1½ 2, typed decimals/fractions via `parseQuantity`; 4 unit chips + More sheet (Volume/Weight/Count); % eaten ¼ ½ ¾ All or none; More details: brand, protein g, fiber g (placeholder "≈ 12 g from your saved food", nothing stored unless typed), "Counts toward fluids", favorite. Inline errors: "Describe the preparation", "Choose how <food> was prepared" + focus to that item's prep chips, quantity message.
  - Tests: RTL T11 (fields, More sheet groups, stepper steps), T12, T13 (reason + focus), T15 (placeholder vs stored override), quantity invalid messages.
  - Satisfies: AC10, AC11, AC12, AC13, AC14, AC15
  - Note: Extra files: `ItemFields.tsx` and `ItemMoreDetails.tsx` (keep ItemRow < 150 lines), `format.ts` (¼ ½ ¾ display), `hooks/useUnitUsage.ts` (per-food and global unit counts from live items for §B4 chips). Rows start collapsed with a summary ("Baked · 1 cup · ½ eaten"); a food added without a preparation starts expanded so the 7-tap new-food path needs no extra tap. A refused Save shows each invalid row's first problem inline, keeps that row open and moves focus to its first preparation chip (AC12; same behaviour for the "Other" text). When the current unit is not among the 4 most-used it is shown as the first chip. The UI components in `src/ui` are presentational (labels via props); the favorite toggle in More details writes `Food.isFavorite` immediately (AC29) and is offered only for an existing catalog food. Typed protein/fiber values must be numbers ≥ 0; anything else leaves the field unset. The `ui` pickers are tested through the item-row RTL tests listed in this task.
- [x] 004-D5 — Inline stage/constraint notes per item
  - Files: `src/ui/AlertCard.tsx` (info variant), `src/features/meals/components/ItemNotes.tsx`, `src/features/meals/components/StagePromptHeader.tsx` (+ tests)
  - Do: Render `useItemNotes` output under each item (stage + constraint grouped in one card, inline suffix), Save stays enabled; `meta` "No typical stage set for this food." with link to `/progress/foods/:id/edit`; header "Set your diet stage to get stage notes ▸" when no stage at `eatenAt`; notes recompute on time change; SR announcement "Note: not typical for the … stage. You can still save."
  - Tests: RTL — AC16 exact text & enabled Save, NPO text, unknown → meta line only, no stage → header prompt while constraint note still shows, removing item removes its note (T19 RTL part), constraint notes AC22/AC23.
  - Satisfies: AC16, AC18, AC19, AC20, AC21, AC22, AC23
  - Note: The item's stage and constraint messages are joined in one info card with the inline suffix once at the end ("… You listed lactose as an intolerance. You can still save — it's kept as a note."). The "No typical stage set for this food." `meta` line links to `/progress/foods/:id/edit` only for an existing catalog food (a typed new food has no id until saved). The header prompt links to `/progress/stage` and shows whenever no stage was open at the meal time. Announcements: a newly appearing stage note says "Note: not typical for the <stage> stage. You can still save." (UX §8); a constraint-only note says "Note: this food matches something you listed. You can still save." (UX gives no wording for it); notes already present when a draft is restored are not announced (`useNoteAnnouncements.ts`, extra file). `ui/AlertCard` has only the info variant; the care variant belongs to spec 005.
- [x] 004-D6 — Quick-add tiles, Repeat chip, `?repeat=` and Log again prefill
  - Files: `src/features/meals/index.ts` (module contributions: `addSheetTiles` Meal/Drink, Repeat row, routes, `exportTables: ['foods','meals']`), `src/features/meals/components/RepeatChip.tsx`, `src/features/meals/hooks/useRepeatSource.ts`, `src/app/modules.ts` (+ tests)
  - Do: Quick-add "Repeat yesterday's <type>" chip (hidden if no candidate) → `/log/meal/new?repeat=<id>` prefilled via `copyMealForRepeat`, banner "Copied from <relative day>'s <type>. Adjust if needed.", focus on Save; Drink tile → `?type=drink`; unknown/deleted repeat id → empty form, no error; notes run for the new time.
  - Tests: RTL — chip visibility, prefill new ids/now/type, deleted source → empty form; registry contribution test.
  - Satisfies: AC3, AC4, AC9
  - Note: Registry additions needed for this task (application/modules/types.ts): `AddSheetTile.open(navigate)` now receives the router's navigate from the Quick-add sheet (tiles are static definitions with no router access); new `addSheetRepeat` contribution (component rendered in spec 001's existing Repeat slot, gets `{ onClose }`); `exportTables?: UserTableName[]` as listed in ARCH §5. Contributions live in `features/meals/contributions.ts`, exported through `index.ts`; tile labels `quickAdd.meal`/`quickAdd.drink` added to `app/strings.ts` (where the sheet resolves tile labels). Icons use the existing `plus` glyph (no meal/drink icon is bundled yet).
  - Note: The repeat candidate uses the default meal type for now (§B12) and yesterday by `useToday`; `previousLocalDate` was exported from `domain/meals/repeat.ts` for this. Banner day wording: "today", "yesterday", else a short date ("Oct 20's lunch") for older sources reached through Log again (D7). Focus moves to Save after the heading's own focus. The 001 Quick-add test "renders no tiles when no module contributes any" now builds its registry without the meals tiles, and a new test checks the Meal/Drink tiles.
- [x] 004-D7 — Today tiles and timeline rows, meal detail, edit, delete with Undo
  - Files: `src/features/meals/components/{MealTallyTiles,FluidsList,MealTimelineRow,MealDetail}.tsx`, `src/features/meals/hooks/useDailyAggregate.ts`, `src/features/meals/index.ts` (`todayContributions`) (+ tests)
  - Do: Tally tiles "Meals today N / small meals" and "Fluids <ml> from N drinks" (display rounding, user fluid unit), tap Fluids → list with "not counted toward fluids" items; timeline rows (newest first, "ⓘ 1 note") with ⋯ Edit · Log again · Delete (Undo snackbar); `/log/meal/:mealId` detail (stage at `eatenAt`, items, saved notes, food links, deleted food label "This food was deleted"); `/log/meal/:id/edit` reuses MealForm with "Save changes".
  - Tests: RTL — AC41 tile counts, AC42 not-counted row, live update after edit/delete (AC43), Log again path, delete + Undo restores meal and note.
  - Satisfies: AC4, AC25, AC26, AC41, AC42, AC43
  - Note: Extra files: `MealsTimeline.tsx` (today's meal rows + delete/Undo snackbar), `fluid-format.ts`. Contributions: tiles in slot `today-cards` (order 1, before the profile card), rows in a new `today-timeline` slot that `TodayScreen` now renders (its empty state shows only when no module contributes rows; the meals timeline shows the same calm empty line on a day without meals). This is the minimal row contribution accepted for the Journal/timeline spec gap; Journal day lists are not built here.
  - Note: Fluids tile = effective fluids in the user's display unit (`settings.units.fluid`, rounded to 10 ml / 0.5 fl oz at render) with "from N drinks" = contributing items; the check-in override (spec 006) is not wired yet (DailyHealth is still a stub). The Fluids list is a sheet. Rows link to `/log/meal/:mealId` (new detail route, normal screen with nav); ⋯ is a sheet with Edit · Log again · Delete; Log again opens `?repeat=<id>` (D6). Meal detail shows weekday/date/time, the stage at `eatenAt` via `stageAt` (or "No stage set"), items with links to `/progress/foods/:foodId` (screen built in 004-E2), "This food was deleted" for deleted foods, and saved notes; it does not mark notes read (UX F4 — the read status service arrives in D8). "Log symptom after this" (spec 005) is not included.
- [x] 004-D8 — Notes & prompts inbox and alert detail (stage notes)
  - Files: `src/features/alerts/components/{AlertsInbox,AlertDetail}.tsx`, `src/features/alerts/index.ts`, `src/application/alerts/alert-service.ts` (`markRead`, `markAllRead`) (+ tests)
  - Do: `/alerts` Unread/All, grouped Care prompts / Stage notes, "Mark all as read"; `/alerts/:alertId` stored message, source "Basic note", stage at the time (`stageCode` snapshot), link to related meal; opening marks read. Today "N notes to look at [View]" card via `todayContributions`. No individual delete (UX §6.9). Shared with 005.
  - Tests: RTL — inbox grouping/filter, detail renders snapshot stage, mark read/all; service — `markRead` writes `status`, `readAt`, change row.
  - Satisfies: AC17
  - Note: Implements UX §6.9 only (spec gap: no inbox ACs). Routes `/alerts` and `/alerts/:alertId` and the Today card are contributed by the `core` module (alerts are shared with spec 005, so not tied to `meals`); the card sits in `today-cards` at order 30 (after tiles and profile card) and renders only while unread notes exist. `AlertService` (`markRead`, `markAllRead`) is wired as `services.alerts`. Rows show a time stamp from the alert's `createdAt` (time today, else short date) and the stored message, in the info card style; Care prompts appear only when red flags exist (spec 005). The detail shows the stored message, the source ("Basic note" / "Refined with AI" / "Care prompt"), "Stage at the time" from the `stageCode` snapshot (absent for constraint notes) and "View meal"; opening it marks it read. Care-team contacts on the detail are spec 005's (red flags only). The meal detail still does not mark notes read (UX F4); not part of D7/D8 Do.
  - Note: Phase D exit verified 2026-10-26 — RTL T2, T7, T10–T13, T15, T19, T25, T36 green (queried by role/label); axe: new E2E check `axe: spec 004 meal form` on `/log/meal/new` (empty, then with an item expanded and an inline note) passes on Chromium mobile-390/360 after fix `b7d12ee` (accessible names now contain the visible labels); search perf < 30 ms per keystroke on 600 foods (`useFoodSearch.test.tsx`). Full suite 155 files / 1,206 tests, `lint`, `lint:copy`, `typecheck`, `build`, and all 118 Chromium E2E tests (mobile-390, mobile-360; WebKit unavailable here, user-approved) green. Separate commit `a963833` reverted formatting churn that an earlier directory-wide prettier run had added to unrelated files. ACs ticked in the spec: AC1, AC6–AC26, AC29, AC30, AC41, AC42, AC45; AC2–AC5, AC28 and AC44 wait for the E5 tap-count/reload E2E, AC43 for the spec 006 check-in auto-sum, AC32–AC40 for Phase E.

## Phase E — Foods screens, E2E, fixtures & docs
Goal: food list/detail/edit, end-to-end proof and documentation · Exit criteria: RTL T27, T31, T32; E2E T3, T4, T5, T35, T39 green at 390×844 (offline run included, network guard on); golden v1 fixture round-trips; docs merged.
- [x] 004-E1 — Foods list `/progress/foods`
  - Files: `src/features/foods/components/FoodsList.tsx`, `src/features/foods/hooks/useFoodsList.ts`, `src/features/foods/index.ts` (`progressSegments`) (+ tests)
  - Do: Inclusion rule (user-created, or eaten ≥ 1, or status ≠ Not tried; unused seeds only with "Include built-in foods"), "Show hidden foods" toggle, filter chips All / Tolerated / Caution / Avoid for now / Not tried, sorts Recently eaten · Most eaten · A–Z · Status.
  - Tests: RTL T27.
  - Satisfies: AC32
  - Note: The `progressSegments` entry for Foods already existed on the `meals` module (spec 001); this task adds the `/progress/foods` route (`foodRoutes` from `features/foods/index.ts`, registered on the `meals` module) whose screen wraps itself in `ProgressFrame`. "Eaten ≥ 1" uses `Food.useCount` and the row's "last <date>" uses `lastUsedAt` (the save time); exposures with `percentEaten` rules are shown on the food detail (E2). Filters are toggle chips; sort is a select; the two toggles are checkboxes. A deleted food never appears. Extra files: `ToleranceBadge.tsx` (icon + word, UX §2), `food-undo.ts` + `FoodUndoSnackbar.tsx` (Undo after deleting a food on the edit screen, E3). UX's search box and "+ Add a food" button are not in this task.
- [x] 004-E2 — Food detail `/progress/foods/:foodId`
  - Files: `src/features/foods/components/{FoodDetail,ToleranceChips,FoodEvidence}.tsx`, `src/features/foods/hooks/useFoodEvidence.ts` (+ tests)
  - Do: Status chips (immediate `setTolerance`, snackbar "Status set to Caution." with Undo), evidence "Eaten n times · last <date>", "Symptoms linked to it: k of n times" with list (symptom · severity · date), By stage list; "Only n times logged — too few to see a pattern." when n < 3; `meta` prompt when n ≥ 3 and Not tried; caveat always visible; no percentages; deleted food shows "This food was deleted" and no chips.
  - Tests: RTL T28 UI part, T31 (n < 3, ≥ 3 prompt, caveat), AC35 rendering from fixture.
  - Satisfies: AC33, AC35, AC36, AC37
  - Note: Reactions: spec 005 has not built the Reaction schema or a reactions repository yet, so `useFoodEvidence` reads reactions through one seam (`linkedReactions`, returns none today) — on a live device the linked count is "0 of n" until 005 fills it. The evidence component is tested with the AC35 fixture (10 meals, one at 0 %, 2 linked, 1 not-food-related → "Eaten 9 times", "2 of 9 times", list, by stage). The linked list shows "symptom · severity/10 · date"; By stage rows "<stage> · n× · symptoms after k" (UX wording), "No stage set" for none. Status chip labels follow UX ("Not tried yet"); the snackbar uses the chip label ("Status set to Caution."). "Updated <date> · You decide this." appears under the chips. Extra file: none beyond the plan list (`ToleranceBadge` came with E1). UX's History list and protein line are not in this task.
- [x] 004-E3 — Food edit `/progress/foods/:foodId/edit`
  - Files: `src/features/foods/components/FoodEdit.tsx` (+ test)
  - Do: Fields of AC38 ("Volume per unit (ml)" only for piece/serving/bites/sips; "Usually introduced at" stage or "Not set"; "From built-in guide" when a seed's stage equals the seed value); collision error; "Delete food" (Undo) only when unused, else "Hide from recents and search".
  - Tests: RTL T32 (fields, conditional ml field, collision message, delete vs hide).
  - Satisfies: AC38, AC39, AC40
  - Note: Extra files: `FoodEditFields.tsx` (fields; keeps FoodEdit < 150 lines) and `food-edit-values.ts` (form values ⇄ `FoodEdit` patch, validation). Tags are toggle chips over the 22 built-in tags (custom tags already on a food are kept). Empty optional fields clear the stored value; "Volume per unit (ml)" is shown and saved only for piece/serving/bites/sips and cleared otherwise. "Delete food" is shown only when `useCount = 0` and no meal (live or deleted) references the food; it returns to the Foods list, whose snackbar offers Undo (`food-undo.ts`, same in-memory pattern as spec 003). Otherwise "Hide from recents and search" hides the food and confirms inline. Save returns to the food detail; a name clash shows "You already have a food called <name>." with the typed name.
- [x] 004-E4 — Golden v1 export fixture rows for 004 (high-risk: export format)
  - Files: `src/test/fixtures/export/v1.json`, `src/application/transfer/golden-v1-004.test.ts`
  - Do: Add a seed food, a branded user food, a hidden food, a meal with 3 items (`as_is`, `other` + `preparationOther`, `percentEaten`, `mlPerUnit`) and both alert rule kinds (`stage.*`, `constraint.match`); test parses every row with current schemas and re-serializes deep-equal.
  - Tests: export T38.
  - Satisfies: Export impact (spec §Data)
  - Note: The golden file was produced once from the real services (synthetic data, Full liquid stage, intolerance "lactose") and is now fixed: 3 seed foods (milk, apple_raw, ice_pop with `mlPerUnit` 60), a branded user food (Chicken broth, clear · Swanson), a hidden user food (Rice cakes), one lunch with 3 items (`as_is` + 50 %, `other` + "Sliced thin", ice pop with `mlPerUnit` snapshot) and both alerts (`stage.earliest_after_current`, `constraint.match`). Only the seed rows the meal uses are included, to keep the file small. The test also checks that the stored `foodIds`/`localDate` equal what import recomputes.
- [x] 004-E5 — E2E: tap counts, repeat/log again, draft restore, offline
  - Files: `test/e2e/meal-log.spec.ts`, `test/e2e/meal-offline.spec.ts`
  - Do: T3 Add → Meal → recent chip → Save = 4 taps with last-used values; T4 Quick-add Repeat → Save = 3 taps; T5 ⋯ Log again → Save; T35 draft restore after reload; T39 log meal with `context.setOffline(true)` and network guard (no non-origin request); count taps via a helper.
  - Tests: E2E (Playwright `mobile-390`, Chromium + WebKit).
  - Satisfies: AC2, AC3, AC4, AC28, AC44
  - Note: Run on Chromium `mobile-390` and `mobile-360` only (WebKit is not installable here; user-approved) — the plan names Chromium + WebKit, so the WebKit run is still owed on a machine that has it. The tap counter is a shared helper (`installTapCounter`/`resetTaps`/`tapCount` in `test/e2e/helpers.ts`, counting trusted clicks; the spec 003 test's duplicate `Window` declaration moved there) plus `logMealViaForm`. Taps are counted from the Today screen to the Save tap: T3 = 4 (Add, Meal, recent chip, Save) with the last-used "¾ eaten" carried over; T4 = 3 (Add, Repeat chip, Save); T5 = 3 (⋯, Log again, Save). T35 reloads after the 500 ms autosave and restores items and notes. T39 logs a meal with `context.setOffline(true)` after the service worker controls the page; the auto network guard is on in every spec. Fixed time via `page.clock.setFixedTime`, zone America/Chicago.
- [x] 004-E6 — Documentation
  - Files: `docs/USER_GUIDE.md`, `docs/platform/DATA_MODEL.md`, `docs/platform/SCHEMA_HISTORY.md`, `docs/ux/000-app-ui.md`, `docs/ROADMAP.md`, `docs/specs/004-meal-log.md` (AC checkboxes)
  - Do: User guide sections "Log a meal or drink", "Foods & your status"; record DM-004-1..7 as part of Dexie v1 / exportVersion 1; apply UX deltas (As is chip, Volume per unit, Show hidden foods, built-in toggle); roadmap status.
  - Tests: `npm run lint:copy` over changed copy.
  - Satisfies: Definition of Done (docs)
  - Note: Docs: user guide sections "Log a meal or drink" and "Foods & your status"; SCHEMA_HISTORY records DM-004-1..7 as part of Dexie v1 / exportVersion 1 (no bump), the `seedVersion` meta key and the new golden `v1.json`; DATA_MODEL gets a 004 "checked against code" line and notes that `MealItem.mlPerUnit` is accepted on count units only; UX doc gets the deltas (As is chip and required preparation, Volume per unit, Show hidden foods, Include built-in foods); ROADMAP 004 → In review. ARCHITECTURE §5 is not in this task's file list, so the registry additions (`addSheetRepeat`, `AddSheetTile.open(navigate)`, the `today-timeline` slot) are not documented there yet. `npm run lint:copy` passes.
  - Note: Phase E exit verified 2026-10-26 — RTL T27, T31, T32 (and T28 UI) green; E2E T3, T4, T5, T35, T39 green at 390×844 and 360×740 on Chromium with the network guard and an offline run (WebKit unavailable here, user-approved — still owed); golden v1 fixture round-trips; docs updated. Full suite 159 files / 1,229 tests, `lint`, `lint:copy`, `typecheck`, `build` and all 128 Chromium E2E tests green. ACs ticked in the spec: AC2–AC4, AC28, AC32, AC33, AC36–AC40, AC44. Still open: AC5 (data path verified; the ≤ 7-tap new-food path has no tap-count test in the plan), AC34 (import is spec 007 and goal confirmation spec 009), AC35 (evidence logic and rendering verified with the fixture, but reactions only exist with spec 005), AC43 (check-in fluid auto-sum is spec 006).
- [x] 004-E7 — Mark meal notes read on opening meal detail (follow-up, user decision 2026-10-26)
  - Files: `src/application/alerts/alert-service.ts`, `src/features/meals/components/MealDetail.tsx` (+ tests)
  - Do: UX F4 "Opening the meal detail or alert marks it read": opening `/log/meal/:mealId` marks the meal's live unread notes read (`status: 'read'`, `readAt`, one change row each) in one transaction.
  - Tests: service — `markMealNotesRead` marks only that meal's unread notes; RTL — opening the meal detail marks its notes read (failing test first).
  - Satisfies: UX F4 (no spec AC)
  - Note: Tests written first and seen failing (service + RTL). `AlertService.markMealNotesRead(mealId)` marks the meal's live unread notes (via `listForMeal`) read with one `readAt` in one transaction; `MealDetail` calls it once on open. User guide line updated ("opening a note or its meal marks it read").

## AC coverage
| AC | Task(s) |
|---|---|
| AC1 | 004-B2, 004-D2 |
| AC2 | 004-B2, 004-D3, 004-E5 |
| AC3 | 004-B2, 004-D6, 004-E5 |
| AC4 | 004-B2, 004-D6, 004-D7, 004-E5 |
| AC5 | 004-C4, 004-C5, 004-D3 |
| AC6 | 004-C5, 004-D2 |
| AC7 | 004-B1, 004-C4, 004-D1, 004-D3 |
| AC8 | 004-C2, 004-C5 |
| AC9 | 004-B2, 004-D2, 004-D6 |
| AC10 | 004-A2, 004-B2, 004-D4 |
| AC11 | 004-A1, 004-D4 |
| AC12 | 004-D2, 004-D4 |
| AC13 | 004-A1, 004-B1, 004-D4 |
| AC14 | 004-B5, 004-D4 |
| AC15 | 004-C4, 004-D4 |
| AC16 | 004-A3, 004-B3, 004-B4, 004-D5 |
| AC17 | 004-A1, 004-C5, 004-D8 |
| AC18 | 004-C5, 004-D5 |
| AC19 | 004-B3, 004-B4, 004-C5, 004-D5 |
| AC20 | 004-B3, 004-D5 |
| AC21 | 004-B3, 004-D5 |
| AC22 | 004-A2, 004-A3, 004-B4, 004-C5, 004-D5 |
| AC23 | 004-A2, 004-B4, 004-D5 |
| AC24 | 004-B3, 004-C5 |
| AC25 | 004-C6, 004-D7 |
| AC26 | 004-C7, 004-D7 |
| AC27 | 004-C7 |
| AC28 | 004-C1, 004-D1, 004-D3, 004-E5 |
| AC29 | 004-C1, 004-C4, 004-D3 |
| AC30 | 004-C1, 004-C4, 004-D3 |
| AC31 | 004-C5, 004-C6, 004-C7 |
| AC32 | 004-E1 |
| AC33 | 004-C8, 004-E2 |
| AC34 | 004-C3, 004-C5, 004-C8 |
| AC35 | 004-B6, 004-E2 |
| AC36 | 004-E2 |
| AC37 | 004-E2 |
| AC38 | 004-C8, 004-E3 |
| AC39 | 004-C8, 004-E3 |
| AC40 | 004-C8, 004-E3 |
| AC41 | 004-B5, 004-D7 |
| AC42 | 004-B1, 004-B5, 004-D7 |
| AC43 | 004-B5, 004-C6, 004-D7 |
| AC44 | 004-D1, 004-D2, 004-E5 |
| AC45 | 004-C5, 004-D2 |
| DM-004-7 / seeding | 004-A3, 004-C3 |
| Export impact | 004-E4 |

## Risks & mitigations
- **High-risk: `src/domain/schemas` and export shape (A1, A3, C3, E4).** DM-004 changes must land before Dexie v1 /
  `exportVersion 1` ships; if v1 has already shipped when this merges, stop and add a Dexie upgrade + importer step
  (ADR-0006/0011) instead. Mitigation: golden fixture test (E4) and `regression-impact-analyzer` run.
- **Seed UUIDs are a permanent contract** (merge identity in 007). Snapshot-lock the id list in A3; never regenerate.
- **Open spec questions implemented as proposed, pending user confirmation:** Q-004-2 († Regular seed rows and
  gelatin/ice-pop fluid choices), Q-004-3 (pureed/fried modifiers), Q-004-4 (linear stage order), Q-004-6 (no 0 %
  chip), Q-004-8 (branded foods split evidence). Each lives in one data/rule module so a change is a small edit.
- **Spec gap — Journal ownership:** AC4/UX reference meal cards on Journal, but no spec in 001–007 defines the Journal
  day list, filters or search. This plan only contributes meal timeline rows (reused by `/journal/:date` from 001);
  Journal filters/search are not built here — flag to the PM/spec owner.
- **Spec gap — alerts inbox:** routes `/alerts*` and `features/alerts` (inbox) are listed in UX notes/Technical Design
  but no AC defines inbox behaviour; D8 implements UX §6.9 as written and nothing more.
- **Spec gap — `stage.*` messageKey naming:** AC17 requires `messageKey`, B9 names keys `stage.not_typical`/`stage.npo`
  while `ruleId` is `stage.earliest_after_current`/`stage.npo_any_intake`; implement keys exactly as B9 lists them.
- **Perf budgets** (save < 100 ms, search < 30 ms, evidence < 50 ms): perf smoke tests in C5, D1, B6 on the two-year
  dataset; move search ranking to a memoized index if needed.
- **30 s logging target:** E5 tap-count tests guard the 4/3-tap paths; any added confirmation step fails them.

## Rollback / data safety
- All schema changes are additive and pre-release (Dexie v1, `exportVersion 1`); no migration runs, so reverting the
  branch leaves no orphaned schema state. If reverted after users have data, rows written by this feature remain
  valid v1 rows and stay exportable via 007.
- Every write goes through the base repository (change log, soft delete only); meal delete is undoable and cascades
  only to its own Alerts. Seeding never overwrites user edits or tolerance, and never resurrects deleted seeds.
- Save failures keep the draft (`form:meal-new`) — no half-entered meal is lost.

## Verification
- `npm run lint && npm run lint:copy && npm run typecheck && npm test && npm run build && npm run test:e2e`
- Perf smoke: `npm test -- src/test/perf` (save, search, evidence on the two-year dataset, ×3 thresholds in CI).
- Manual on a phone (installed PWA, airplane mode): log a meal from a recent chip in ≤ 4 taps and < 30 s; repeat
  yesterday's lunch; add a new food with brand; see the NPO / not-typical / constraint notes and save anyway; edit and
  delete with Undo; check Today tiles and Fluids list; set a food status and Undo; kill the app mid-entry and resume
  the draft; VoiceOver/TalkBack announcements; 360 px width and large text.

## Done checklist
- [ ] All 45 acceptance criteria in docs/specs/004-meal-log.md are met and checked off.
- [x] Tests per `testing.md` pass (domain unit, repository integration, service with fixed Clock, RTL, E2E at 390×844 incl. offline, perf smoke, golden fixture); `npm run lint` and `npm run typecheck` clean.
- [ ] `code-reviewer` run with no open blocking findings.
- [ ] `regression-impact-analyzer` run (touches `db/`-adjacent schemas, `domain/`, shared `ui/`).
- [x] Docs updated: `docs/USER_GUIDE.md` (meal log, foods), `docs/platform/` (DATA_MODEL, SCHEMA_HISTORY), UX deltas.
- [x] `docs/ROADMAP.md` status updated.
