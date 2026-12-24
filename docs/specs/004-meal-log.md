# 004 — Meal & drink log, food catalog, stage-check notes, food tolerance
Status: Draft   ·   Milestone: M1 (v1 Log-first MVP)   ·   Updated: 2026-10-24

Depends on: 001 (scaffold, drafts, Snackbar/Undo, module registry), 002 (profile constraints), 003 (stage history,
`stageAt`). Consumed by: 005 (meal suggestions), 006 (fluid auto-sum), 007 (export), 009 (metrics), 010 (reports),
011 (AI refinement). Cross-cutting rules (drafts, undo, copy, routing privacy): spec 000 and `docs/ux/000-app-ui.md`.

## Problem
After lower-abdominal surgery the user is relearning which foods and drinks they tolerate while moving through
physician-set diet stages (D1). They log 6–12 times a day, often tired, one-handed, in bed. If logging takes more than
a few seconds they stop, and the food ↔ reaction history that everything else (reactions, goals, reports) depends on
never exists. They also want a gentle heads-up when a food isn't typical for their current stage or conflicts with
their own listed constraints (D2) — without the app ever blocking, advising, or deciding.

## Goals / Non-goals
**Goals**
- G1 Log a meal or drink with one or more items in ≤ 30 s (non-negotiable); repeat-a-meal in ≤ 3 taps; single recent
  food in ≤ 4 taps (UX F3).
- G2 Every item links a `Food` (ADR-0007); a seeded catalog derived from D1 key-food lists makes the stage check useful
  from the first meal (resolves grill **Q2**).
- G3 Record preparation, quantity + unit (incl. bites/sips), % eaten, optional brand, protein g, fiber g (D7, D8).
- G4 Recents, favorites, "repeat yesterday's <meal>", "log again" (ux-accessibility rule).
- G5 Rule-based stage-check note, inline before save, stored as an `Alert` on save, never blocking (D2), including
  diet-constraint matching (resolves grill **Q5**: yes, in v1).
- G6 Food detail with user-set tolerance status and evidence counts with sample size (D4).
- G7 Meals/day and daily fluid totals derived on read, never stored (D7, data-model rule 9).

**Non-goals**
- AI refinement of notes (spec 011); percentages, baselines, per-preparation breakdowns (spec 010).
- Nutrition database lookup or any estimated nutrition (D7, privacy rule "never invent nutritional facts").
- Barcode scanning, photos, merging duplicate foods (future spec + migration, ADR-0007).
- Reminders (D15). Goal evaluation (spec 009) — this spec only guarantees the data the metrics need.

## User stories & acceptance criteria

### S1 — As the patient, I want to log what I ate in a few taps, so that logging never feels like a chore
- [x] AC1: Given I open `/log/meal/new` at 12:40 local time, When the form renders, Then time = now ("Now · 12:40 PM")
  and meal type = Lunch per the time-of-day table (§Behavior B1), and the Save bar shows "Add at least one food".
- [x] AC2: Given a food is in Recent, When I tap its chip, Then exactly one item is added with that food's last-used
  preparation, quantity, unit, brand and % eaten (§B3), and Save becomes enabled — total path Add → Meal → chip → Save
  is 4 taps.
- [x] AC3: Given I have a live Lunch on yesterday's `localDate`, When I open the Quick-add sheet at lunchtime, Then a
  chip "Repeat yesterday's lunch" is shown; When I tap it and then Save, Then a new meal is saved with copies of the
  source items (new item ids), `eatenAt` = now, `mealType` = lunch — 3 taps total.
- [x] AC4: Given a meal card on Today or Journal, When I choose ⋯ → Log again → Save, Then a new meal is saved as in AC3
  from that meal (3 taps).
- [ ] AC5: Given I type "custard" and no live food matches, When I tap "+ Add “custard” as a new food", pick a
  preparation, a quantity quick-chip and a unit chip, and Save, Then one new `Food` (`tolerance: 'not_tried'`,
  `earliestStage` absent, `seedKey` absent) and one meal are created **in the same transaction**, in ≤ 7 taps plus
  typing.
- [x] AC6: Given I add a food and then cancel the form choosing Discard, When I search for that typed name again,
  Then no `Food` was created for it.
- [x] AC7: Given I typed "Chicken Broth, clear" and a live food with the same `nameKey` and no brand exists, When I view
  results, Then the existing food is listed and no "+ Add" row is offered for the identical name (no duplicate food).
- [x] AC8: Given I add 3 items, When I save, Then one `Meal` with `items.length = 3` and `foodIds` = distinct food ids
  is stored, `localDate` is derived from `eatenAt` + `tz`, and the save completes (tap → note/snackbar) in < 100 ms
  on the perf fixture (ARCHITECTURE §14).
- [x] AC9: Given I tap Add → Drink, When the form opens (`?type=drink`), Then the title is "Log drink", meal type is
  Drink, Recent shows only foods with `isFluidDefault = true`, and new items default `isFluid = true`.

### S2 — As the patient, I want to describe each item accurately but optionally, so that my history is useful later
- [x] AC10: Given an item row is expanded, When I view it, Then I can set preparation (9 chips incl. "As is" and
  "Other"), amount (stepper, quick chips ¼ ½ 1 1½ 2, typed decimals or "1/2"), unit (4 most-used + More → all 11
  units), % eaten (¼ ½ ¾ All, or none = not recorded), and under "More details": brand, protein g, fiber g,
  "Counts toward fluids", favorite.
- [x] AC11: Given I choose preparation "Other", When I save without text, Then save is refused with "Describe the
  preparation"; with text, `preparation = 'other'` and `preparationOther` holds the text (≤ 60 chars).
- [x] AC12: Given I add a brand-new food, When its item opens, Then "As is" is already chosen, its details are open so I
  can change it, and Save works on the first tap (Q-004-1, changed 2026-12-23). An older draft with no preparation is
  still refused with "Choose how <food> was prepared", and focus moves to that item's preparation chips.
- [x] AC13: Given quantity 0, negative, > 10,000 or non-numeric, When I try to save, Then save is refused with an
  inline message on that item; quantities "1/2", "1.5", "¾" parse to 0.5, 1.5, 0.75.
- [x] AC14: Given the food has `proteinGPerUnit = 6` and `defaultUnit = piece`, When I log 2 pieces and leave protein
  blank, Then the protein field shows the placeholder "≈ 12 g from your saved food" and nothing is stored in
  `proteinG`; When I type 10, Then `proteinG = 10` is stored.
- [x] AC15: Given I enter brand "Swanson" on an item whose food is "Chicken broth, clear" (no brand), When I save,
  Then the item links a Food with (`nameKey` of "chicken broth clear", brand "Swanson") — existing or newly created
  with `category`, `tags`, `defaultUnit`, `isFluidDefault`, `earliestStage` copied from the unbranded food — and the
  item snapshots `foodName` and `brand`.

### S3 — As the patient, I want a gentle note when a food isn't typical for my stage or conflicts with my constraints, so that I notice without being stopped
- [x] AC16: Given the stage open at `eatenAt` is Full liquid (order 3) and I add "Apple, raw with skin"
  (`earliestStage: regular`), When the item is added, Then an inline info note appears under it: "Not typical for the
  Full liquid stage. Apple, raw with skin is usually introduced at Regular. You can still save — it's kept as a note."
  and the Save button stays enabled.
- [x] AC17: Given AC16, When I save, Then exactly one `Alert` exists with `kind: 'stage_note'`, `source: 'rules'`,
  `status: 'unread'`, `ruleId: 'stage.earliest_after_current'`, `relatedType: 'meal_item'`, `relatedId` = item id,
  `relatedParentId` = meal id, `stageCode: 'full_liquid'`, `messageKey` + `messageParams` and a rendered `message`,
  `dedupKey: 'stage:<itemId>:stage.earliest_after_current'`, `refinementStatus: 'not_applicable'` (v1; §B9).
- [x] AC18: Given I remove that item before saving, When I save, Then no Alert is created for it.
- [x] AC19: Given the current stage is NPO, When I add any food or drink (including water), Then the note reads "Not
  typical for the NPO (nothing by mouth) stage. You can still save — it's kept as a note." and on save an Alert with
  `ruleId: 'stage.npo_any_intake'` is stored.
- [x] AC20: Given the food's `earliestStage` is absent (unknown), When I add it, Then no stage note and no Alert are
  created, and a `meta` line reads "No typical stage set for this food." with a link to edit the food.
- [x] AC21: Given no diet stage was open at `eatenAt`, When I add any food, Then no stage note is produced and the header
  shows "Set your diet stage to get stage notes ▸"; constraint notes (AC22) still run.
- [x] AC22: Given my profile lists intolerance "Lactose" and I add "Milk" (`tags` include `lactose`), When the item is
  added, Then the note includes "You listed lactose as an intolerance." and on save a separate Alert with
  `ruleId: 'constraint.match'`, `messageParams.constraints` = "lactose", `dedupKey:
  'constraint:<itemId>'` is stored (independent of stage).
- [x] AC23: Given my preference "Vegetarian" and I add "Chicken, pureed" (`tags: [poultry]`), Then a constraint note
  "You listed vegetarian as a preference." appears; Given allergy "peanuts" and a user-created food "Peanut butter
  toast" with no tags, Then a constraint note appears via the whole-word name match (§B8 step 3).
- [x] AC24: Given the stage at `eatenAt` is backdated into an earlier history entry (Pureed) while the current stage is
  Soft, When I log "Scrambled eggs" (`earliestStage: soft`) at that earlier time, Then the note uses Pureed (the stage
  open at `eatenAt`, via `stageAt`), not the current stage.
- [x] AC25: Given a saved meal with a stage note, When I edit it and (a) remove the item, Then its Alerts are
  soft-deleted; (b) change nothing relevant, Then the existing Alert is kept unchanged (still read/unread as before);
  (c) change `eatenAt` so a different stage applies and the outcome changes, Then the old Alert is soft-deleted and a
  new unread Alert is created.
- [x] AC26: Given a meal with Alerts, When I delete the meal, Then the meal and its Alerts are soft-deleted in one
  transaction; When I tap Undo, Then both are restored.
- [x] AC27: Given I change my diet stage after logging, When I open older meals, Then no Alerts are created, removed or
  rewritten retroactively.

### S4 — As the patient, I want recents and favorites to match how I actually eat, so that I rarely type
- [x] AC28: Given I have logged 15 distinct foods, When I open the meal form, Then Recent shows the 12 most recently
  used non-hidden live foods ordered by `lastUsedAt` desc, two lines max with "+ N more".
- [x] AC29: Given I star a food (chip ⋯ or item "Add to favorites"), Then `isFavorite = true` and it appears under
  Favorites ★; un-starring removes it.
- [x] AC30: Given I choose "Hide from recents" on a chip, Then `Food.hiddenAt` is set and the food disappears from
  Recent, Favorites and search; Given I later type its exact name and add it, Then the same food is reused and
  `hiddenAt` is cleared.
- [x] AC31: Given a meal is saved, Then for each distinct food in it `lastUsedAt` = save time and `useCount` += 1; on
  edit, foods added +1 and foods removed −1 (min 0); on meal delete −1 and on restore +1.

### S5 — As the patient, I want to see and set how each food sits with me, so that I can decide what to try again
- [x] AC32: Given `/progress/foods`, When it loads, Then it lists live foods that are user-created, or eaten ≥ 1 time,
  or have a status other than Not tried (built-in unused seed foods only appear when "Include built-in foods" is on);
  filter chips All / Tolerated / Caution / Avoid for now / Not tried and sort Recently eaten · Most eaten · A–Z ·
  Status work.
- [x] AC33: Given a food detail, When I tap a status chip, Then `tolerance` and `toleranceUpdatedAt` are saved
  immediately, `food.toleranceChanged` is emitted, and a snackbar "Status set to Caution." with Undo appears; Undo
  restores the previous `tolerance` and `toleranceUpdatedAt`.
- [ ] AC34: Given any code path other than an explicit user tap on a status chip (meal save, import, goal
  confirmation without the user's choice, seed update), Then `Food.tolerance` is never changed.
- [x] AC35: Given a food logged in 10 live meals, one of them with `percentEaten = 0` (not an exposure, §B10), with 2 meals linked to
  a reaction and 1 further meal followed within 6 h only by a "Not food-related" reaction, When I open food detail,
  Then it shows "Eaten 9 times · last <date>", "Symptoms linked to it: 2 of 9 times" with the linked reactions listed
  (symptom · severity · date) and a By stage list with n and linked count per stage; the not-food-related reaction is
  not counted; nothing is attributed by timing alone (D18); no percentages are shown in v1. *(Closed 2026-11-10 by
  spec 012 AC7: food detail now reads linked reactions from the database — `useFoodEvidence`.)*
- [x] AC36: Given n < 3 exposures, Then food detail shows "Only n times logged — too few to see a pattern."; Given
  n ≥ 3 and status Not tried, Then the `meta` line "You've logged this n times. Set a status if you'd like." appears.
- [x] AC37: Given food detail, Then the observation caveat ("These are observations from your own entries, not
  medical advice…") is always visible below the evidence.

### S6 — As the patient, I want to edit a food's details, so that notes and defaults fit me
- [x] AC38: Given `/progress/foods/:foodId/edit`, Then I can edit name, brand, category, tags, default unit, default
  quantity, default preparation, protein g / fiber g per default unit, "Counts as a drink (fluids)", "Volume per unit
  (ml)" (only when default unit is piece/serving/bites/sips), and "Usually introduced at" (stage or "Not set");
  seed foods whose stage is unchanged show "From built-in guide".
- [x] AC39: Given I rename a food to a name whose `nameKey` + brand equals another live food, When I save, Then it is
  refused with "You already have a food called <name>."
- [x] AC40: Given a food with `useCount = 0` and not referenced by any meal item (live or deleted), Then "Delete food"
  soft-deletes it with Undo; otherwise only "Hide from recents and search" is offered.

### S7 — As the patient, I want today's meal count and fluid total to update by themselves, so that I can follow the "small meals, fluids" tips
- [x] AC41: Given today has live meals Breakfast, Snack, Lunch and two Drink meals, Then the Today tile shows "3" meals
  (drinks excluded) and Fluids = sum of item fluid ml (§B11) with "from N drinks" (N = fluid items contributing > 0 ml).
- [x] AC42: Given a fluid item "Water 8 fl oz, ½ eaten", Then it contributes 118 ml (8 × 29.5735 × 0.5, rounded at
  display); Given "Ice pop 1 piece" with no `mlPerUnit`, Then it contributes 0 ml and the Fluids list marks it "not
  counted toward fluids".
- [ ] AC43: Given I edit or delete a drink, Then Today and the check-in fluid auto-sum (spec 006) reflect the change
  without any stored total being updated (no `fluid*`/`mealCount` field is written anywhere).

### S8 — As the patient, I want my half-entered meal to survive interruptions
- [x] AC44: Given I add items and the app is closed, When I reopen `/log/meal/new`, Then I'm asked "Continue your meal
  from 12:38 PM?" [Continue] [Start new] and Continue restores all fields (draft key `form:meal-new`, spec 001).
- [x] AC45: Given the IndexedDB write fails, When I tap Save, Then the form stays, the draft is kept, and the calm banner
  "Couldn't save just now. Your meal is kept as a draft — try Save again." is shown; no health data is logged to the
  console.

## Data
Field definitions are in `docs/platform/DATA_MODEL.md` §3.4–3.6, §3.12; only refinements and changes are listed here.

### Entities touched
| Entity | Use |
|---|---|
| `Food` (`foods`) | catalog, seed rows, tolerance, favorites, recents, constraint tags |
| `Meal` / `MealItem` (`meals`) | the log; `foodIds` derived; `localDate` derived |
| `Alert` (`alerts`) | `kind: 'stage_note'`, `source: 'rules'` for stage and constraint notes |
| `DietStageEntry` (read) | `stageAt(eatenAt)` (spec 003) |
| `PatientProfile` (read) | `allergies[]`, `intolerances[]`, `preferences[]` (spec 002) |
| `Reaction` (read) | food evidence |
| `meta` | `seedVersion` |
| `drafts` | `form:meal-new`, `form:meal-edit:<mealId>` |

### DATA_MODEL change required
All are additive and land before Dexie v1 / `exportVersion 1` ships, so **no migration** is needed; if any lands after
first release it needs a Dexie upgrade + importer step per ADR-0006/0011.

| # | Change | Type / validation | Why |
|---|---|---|---|
| DM-004-1 | `Food.hiddenAt?: Instant` | absent = visible; not indexed (recents filter in memory) | UX "Hide from recents and search" (§6.11) |
| DM-004-2 | `Food.mlPerUnit?: number` | > 0, ≤ 2,000; allowed only when `defaultUnit ∈ {piece, serving, bites, sips}` | fluid counting for non-volume units (UX Q-UX-4; DATA_MODEL §1.3 "[spec 004]") |
| DM-004-3 | `MealItem.mlPerUnit?: number` | > 0, ≤ 2,000; snapshot of `Food.mlPerUnit` at log time when `item.unit === food.defaultUnit` and unit is non-volume | keeps daily fluid derivation meal-only and history stable if the food is later edited |
| DM-004-4 | Preparation code **`as_is`** added (label "As is") | additive code (ADR-0013) | drinks and ready-to-eat foods need a truthful value because `preparation` stays required |
| DM-004-5 | `FoodCategory` finalized: `beverage, broth_soup, dairy, lean_protein, legume, refined_grain, whole_grain, fruit, vegetable, fat, sweet, supplement, other` | replaces the "e.g." list; `high_fiber` moves to a tag | single-valued category; fiber is a property |
| DM-004-6 | `FoodTag` vocabulary (`domain/reference/food-tags.ts`): `lactose, dairy, gluten, egg, soy, peanut, tree_nut, sesame, fish, shellfish, meat, poultry, honey, caffeine, alcohol, spicy, carbonated, high_fiber, high_fat, high_sugar, seeds, skin` | `Food.tags` must be codes from this list or `custom:<slug>` | deterministic constraint matching (§B8) |
| DM-004-7 | Seed `Food` rows use **fixed UUIDs** defined in `domain/reference/seed-foods.ts` (not `ids.uuid()`) | convention, no schema change | the same seed food has the same id on every install, so import-merge (spec 007) doesn't duplicate seeds |

`MealItem.preparation` **stays required** (DATA_MODEL wins for data); see Q-004-1 for the UX conflict.

### Indexes
No new indexes. Uses `foods.nameKey | lastUsedAt | tolerance | seedKey`, `meals.eatenAt | localDate | *foodIds`,
`alerts.[relatedType+relatedId] | status`, `reactions.*mealIds | observedAt`.

### Seed catalog (resolves Q2) — `domain/reference/seed-foods.ts`, `SEED_VERSION = 1`
Derived from the D1 key-food lists; each row's `earliestStage` is the D1 stage that first lists it. Rows marked †
are derived *by exclusion* from the Low-residue description (high-fiber/skin/seeds foods → Regular) and need user
confirmation (Q-004-2). No protein/fiber/ml values are seeded (privacy rule: never invent nutrition). All seed rows:
`tolerance: 'not_tried'`, `isFavorite: false`, `useCount: 0`, `seedKey` = key below.

| seedKey | name | category | defaultUnit · qty | defaultPreparation | isFluidDefault | earliestStage | tags |
|---|---|---|---|---|---|---|---|
| `water` | Water | beverage | fl_oz · 8 | as_is | ✔ | clear_liquid | — |
| `broth_chicken` | Chicken broth, clear | broth_soup | cup · 1 | boiled | ✔ | clear_liquid | poultry |
| `broth_beef` | Beef broth, clear | broth_soup | cup · 1 | boiled | ✔ | clear_liquid | meat |
| `broth_vegetable` | Vegetable broth, clear | broth_soup | cup · 1 | boiled | ✔ | clear_liquid | — |
| `gelatin_plain` | Gelatin, plain | sweet | cup · 0.5 | as_is | ✔ | clear_liquid | high_sugar |
| `juice_apple` | Apple juice, pulp-free | beverage | fl_oz · 4 | as_is | ✔ | clear_liquid | high_sugar |
| `juice_white_grape` | White grape juice, pulp-free | beverage | fl_oz · 4 | as_is | ✔ | clear_liquid | high_sugar |
| `ice_pop` | Ice pop | sweet | piece · 1 | as_is | ✔ | clear_liquid | high_sugar |
| `tea_herbal` | Herbal tea | beverage | fl_oz · 8 | as_is | ✔ | clear_liquid | — |
| `electrolyte_drink` | Electrolyte solution | beverage | fl_oz · 8 | as_is | ✔ | clear_liquid | — |
| `milk` | Milk | dairy | cup · 1 | as_is | ✔ | full_liquid | dairy, lactose |
| `yogurt_drink` | Yogurt drink | dairy | fl_oz · 8 | as_is | ✔ | full_liquid | dairy, lactose |
| `soup_cream_strained` | Cream soup, smooth & strained | broth_soup | cup · 1 | boiled | ✔ | full_liquid | dairy, lactose |
| `cereal_cream_of_wheat` | Cream of wheat (refined hot cereal) | refined_grain | cup · 0.5 | boiled | | full_liquid | gluten |
| `cereal_cream_of_rice` | Cream of rice (refined hot cereal) | refined_grain | cup · 0.5 | boiled | | full_liquid | — |
| `ice_cream` | Ice cream, plain | sweet | cup · 0.5 | as_is | | full_liquid | dairy, lactose, high_sugar |
| `pudding` | Pudding, smooth | sweet | cup · 0.5 | as_is | | full_liquid | dairy, lactose, high_sugar |
| `milkshake` | Milkshake | sweet | fl_oz · 8 | as_is | ✔ | full_liquid | dairy, lactose, high_sugar |
| `oral_supplement` | Oral nutrition supplement (e.g. Ensure, Boost) | supplement | fl_oz · 8 | as_is | ✔ | full_liquid | — |
| `chicken_pureed` | Chicken, pureed | lean_protein | cup · 0.5 | pureed | | pureed | poultry |
| `beef_pureed` | Beef, pureed | lean_protein | cup · 0.5 | pureed | | pureed | meat |
| `potatoes_mashed_smooth` | Mashed potatoes, smooth | vegetable | cup · 0.5 | pureed | | pureed | — |
| `carrots_pureed` | Carrots, pureed | vegetable | cup · 0.5 | pureed | | pureed | — |
| `squash_pureed` | Squash, pureed | vegetable | cup · 0.5 | pureed | | pureed | — |
| `applesauce` | Applesauce | fruit | cup · 0.5 | pureed | | pureed | — |
| `peaches_pureed` | Peaches, pureed | fruit | cup · 0.5 | pureed | | pureed | — |
| `yogurt_smooth` | Yogurt, smooth (no fruit pieces) | dairy | cup · 0.5 | as_is | | pureed | dairy, lactose |
| `beans_refried_strained` | Refried beans, smooth/strained | legume | cup · 0.5 | pureed | | pureed | high_fiber |
| `hummus_smooth` | Hummus, smooth | legume | tbsp · 2 | pureed | | pureed | sesame, high_fiber |
| `beef_ground_gravy` | Ground beef with gravy | lean_protein | cup · 0.5 | — | | soft | meat |
| `chicken_chopped_gravy` | Chopped chicken with gravy | lean_protein | cup · 0.5 | — | | soft | poultry |
| `fish_soft` | Fish, soft (e.g. cod, tilapia) | lean_protein | oz · 3 | baked | | soft | fish |
| `eggs_scrambled` | Scrambled eggs | lean_protein | piece · 2 | — | | soft | egg |
| `carrots_cooked_soft` | Carrots, well-cooked | vegetable | cup · 0.5 | steamed | | soft | — |
| `green_beans_cooked_soft` | Green beans, well-cooked | vegetable | cup · 0.5 | steamed | | soft | — |
| `peaches_canned` | Canned peaches (no skin) | fruit | cup · 0.5 | as_is | | soft | high_sugar |
| `pears_canned` | Canned pears (no skin) | fruit | cup · 0.5 | as_is | | soft | high_sugar |
| `pasta_soft` | Pasta, soft-cooked | refined_grain | cup · 1 | boiled | | soft | gluten |
| `rice_white` | White rice | refined_grain | cup · 0.5 | boiled | | soft | — |
| `banana` | Banana | fruit | piece · 1 | raw | | soft | — |
| `bread_white` | White bread | refined_grain | piece · 1 | baked | | low_residue | gluten |
| `chicken_tender` | Chicken breast, tender | lean_protein | oz · 3 | baked | | low_residue | poultry |
| `zucchini_peeled_cooked` | Zucchini, peeled & cooked | vegetable | cup · 0.5 | steamed | | low_residue | — |
| `apple_peeled_cooked` | Apple, peeled & cooked | fruit | cup · 0.5 | baked | | low_residue | — |
| `apple_raw` † | Apple, raw with skin | fruit | piece · 1 | raw | | regular | high_fiber, skin |
| `salad_greens` † | Salad greens, raw | vegetable | cup · 1 | raw | | regular | high_fiber |
| `carrots_raw` † | Carrots, raw | vegetable | cup · 0.5 | raw | | regular | high_fiber |
| `bread_whole_wheat` † | Whole-wheat bread | whole_grain | piece · 1 | baked | | regular | gluten, high_fiber |
| `rice_brown` † | Brown rice | whole_grain | cup · 0.5 | boiled | | regular | high_fiber |
| `popcorn` † | Popcorn | whole_grain | cup · 1 | other | | regular | high_fiber |
| `nuts_mixed` † | Nuts, mixed | fat | oz · 1 | as_is | | regular | tree_nut, peanut, high_fiber |
| `beans_whole` † | Beans, whole (e.g. black, kidney) | legume | cup · 0.5 | boiled | | regular | high_fiber, skin |

Note: `eggs_scrambled.defaultPreparation` is left absent (scrambling isn't one of the codes); the item starts as
"As is" (§B3), and the user's choice becomes the last-used default. "—" = no default preparation.

Seeding rules: `FoodSeedService.ensureSeeds()` runs in reconcile on `app.started` and after `import.completed`. For
each seed row it looks up `foods` by `seedKey` **including soft-deleted rows**; missing → insert, unless a live
user-created food with the same `nameKey` and no brand exists — then the seed is skipped while that food exists, and
the user's food keeps its settings and gets no `seedKey` (user decision 2026-10-26, Q-004-11); present and
`meta.seedVersion < SEED_VERSION` → for each seed field, overwrite only if the stored value still equals the previous
seed version's value (user edits win; no extra field needed); soft-deleted seed rows are never resurrected. Then
`meta.seedVersion = SEED_VERSION`. Seeding never touches `tolerance`, `isFavorite`, `hiddenAt`, `useCount`,
`lastUsedAt`.

### Export / import impact
- JSON: `foods` (incl. seed rows, `hiddenAt`, `mlPerUnit`), `meals` (items incl. `mlPerUnit`), `alerts` exported per
  ADR-0006; import recomputes `localDate` and `foodIds`.
- CSV (spec 007): `foods.csv`, `meal_items.csv` (one row per item, derived `fluid_ml`, `protein_g_eaten`,
  `stage_at_meal`), `alerts.csv`.
- Golden fixture `test/fixtures/export/v1.json` must include: a seed food, a user food with brand, a hidden food, a
  meal with 3 items incl. `as_is`, `other`+`preparationOther`, `percentEaten`, `mlPerUnit`, and both alert rule kinds.

## Behavior & rules

**B1 — Defaults.** Time = `clock.now()`. Meal type from the local time of `eatenAt` in the device zone:
05:00–10:29 breakfast · 10:30–14:29 lunch · 14:30–16:59 snack · 17:00–20:59 dinner · 21:00–04:59 snack (UX F3). If the
user changes the time and hasn't touched meal type, meal type re-defaults; once touched it never re-defaults. Drink
mode forces `drink`. `domain/meals/default-meal-type.ts`.

**B2 — Validation** (MealSchema; DATA_MODEL §3.5–3.6): 1–30 items; `eatenAt ≤ now + 5 min` (backdating unlimited; the
form says "Time must not be in the future." and keeps Save off);
`quantity` > 0 and ≤ 10,000; `percentEaten` ∈ {25, 50, 75, 100} from the UI (schema accepts int 0–100);
`preparation` required, `preparationOther` required iff `other`; `proteinG`, `fiberG` ≥ 0; `mlPerUnit` rules per
DM-004-3; notes ≤ 2,000; names ≤ 120, brand ≤ 80.

**B3 — Item defaults when a food is added.** Look up the most recent live meal item for that food
(`meals.listByFood(foodId)` → max `eatenAt`): copy preparation, preparationOther, quantity, unit, brand, percentEaten,
isFluid. Else food defaults: `defaultPreparation ?? as_is`, `defaultQuantity ?? 1`,
`defaultUnit`, `percentEaten` unset, `isFluid = isFluidDefault` (Drink mode forces `true`). Protein/fiber are never
copied (placeholder only, AC14).

**B4 — Unit chips & stepper.** Chips = the 4 units most used for this food across live items (ties → global usage),
else global top 4; "More" lists all 11 in Volume / Weight / Count groups. Stepper step: ¼ for cup/serving/piece; 1 for
bites/sips/tbsp/tsp/oz/fl_oz; 10 for g/ml. Display rounding: quantities to 2 decimals; fractions shown as ¼ ½ ¾.

**B5 — Food resolution** (`FoodService.resolveOrCreate(name, brand?)`, ADR-0007). `nameKey = normalizeName(name)`
(NFKD, lowercase, strip diacritics/punctuation, collapse spaces); `brandKey = normalizeName(brand ?? '')`. Match a live
food with equal `nameKey` and equal `brandKey`; hidden matches are un-hidden. No match → create (in the save
transaction) with: `name`, `nameKey`, `brand?`, `tags` and `category`/`earliestStage`/`isFluidDefault`/`defaultUnit`
copied from the unbranded live food with the same `nameKey` if one exists (AC15), otherwise `tags: []`,
`defaultUnit` = the item's unit, `isFluidDefault` = the item's `isFluid`. Search results hide the "+ Add" row when an
exact `nameKey` match (no brand) exists.

**B6 — Search.** In-memory list of live, non-hidden foods loaded once per session and kept live by `useLiveQuery`.
Match: `nameKey` prefix first, then any-word prefix (diacritic-insensitive); ranked prefix > word, then `useCount`
desc, then `lastUsedAt` desc; max 30 rows. Budget < 30 ms per keystroke on 600 foods. Search text is never put in the
URL, history state, title, or logs.

**B7 — Stage check rule** (`domain/alerts/stage-rules.ts`, pure). Inputs: `food` (`name`, `earliestStage?`),
`item.preparation`, `stage = stageAt(eatenAt)` (spec 003; may be undefined). Stage order: npo 1, clear_liquid 2,
full_liquid 3, pureed 4, soft 5, low_residue 6, regular 7.
1. `stage` undefined → `none` (no note).
2. `stage = npo` → `not_typical`, `ruleId: 'stage.npo_any_intake'`, for every item.
3. `food.earliestStage` undefined → `unknown` (no Alert in v1; inline `meta` line only, AC20).
4. `effective = food.earliestStage`, modified by preparation (proposal, Q-004-3):
   - `preparation = 'pureed'` and `order(effective) > order('pureed')` → `effective = 'pureed'`.
   - `preparation = 'fried'` and `order(effective) < order('regular')` → `effective = 'regular'`.
5. `order(effective) ≤ order(stage)` → `typical` (no note); else `not_typical`, `ruleId:
   'stage.earliest_after_current'`, params `{ stageName, foodName, earliestStageName }` where `earliestStageName` is
   the label of `effective`.
The order is linear; Low-residue therefore accepts Soft-stage foods and rejects Regular ones (Q-004-4).

**B8 — Constraint match** (`domain/alerts/constraint-match.ts`, pure; resolves Q5). Inputs: `food.tags`,
`food.nameKey`, profile `allergies`, `intolerances`, `preferences`. For each constraint string `c` with
`k = singular(normalizeName(c))` (strip one trailing "s" when length > 3):
1. If `k` is in `CONSTRAINT_TAGS` (below) and any mapped tag ∈ `food.tags` → match.
2. Else if `k.replace(' ', '_')` equals a tag in `food.tags` → match.
3. Else if `k` occurs as a whole word or whole-word sequence in `food.nameKey` (each food word singularized the same
   way) → match.
Preferences only use steps 1–2 (a name match on "vegetarian" is meaningless). Output: matched constraints grouped by
list. `CONSTRAINT_TAGS` (`domain/reference/constraint-tags.ts`):

| normalized constraint | tags |
|---|---|
| lactose | lactose |
| dairy, milk | dairy, lactose |
| gluten, wheat | gluten |
| egg | egg |
| soy | soy |
| peanut | peanut |
| nut, tree nut | tree_nut, peanut |
| sesame | sesame |
| fish | fish |
| shellfish | shellfish |
| caffeine, coffee | caffeine |
| alcohol | alcohol |
| spicy, spicy food | spicy |
| fiber, high fiber | high_fiber |
| fat, fatty, greasy | high_fat |
| sugar, sweet | high_sugar |
| vegetarian | meat, poultry, fish, shellfish |
| vegan | meat, poultry, fish, shellfish, dairy, egg, honey |

Message: one sentence per list, constraints joined with "and" (max 3 named, then "and others"):
"You listed lactose as an intolerance." · "You listed peanuts as an allergy." · "You listed vegetarian as a
preference." Original user casing is shown.

**B9 — Alert creation** (`MealService`, synchronous in the use case, ADR-0005/0010).
- One Alert per (item, rule): stage note (`stage.*`) and constraint note (`constraint.match`). The UI groups both
  under one inline card per item (UX F4, Q-UX-10).
- Message keys and rendered text (`domain/alerts/messages.ts`, reviewed):
  `stage.not_typical` → "Not typical for the {stageName} stage. {foodName} is usually introduced at
  {earliestStageName}."; `stage.npo` → "Not typical for the NPO (nothing by mouth) stage."; `constraint.match` →
  B8 sentence(s). Inline (before save) suffix: " You can still save — it's kept as a note." Stored `message` has no
  suffix; ≤ 600 chars.
- `refinementStatus`: `'not_applicable'` in v1 for all alerts (AI module absent). Spec 011 decides which rule alerts
  become `pending` (ADR-0005 says `not_typical`/`unknown`); constraint alerts are always `not_applicable`.
- `dedupKey`: `stage:<itemId>:<ruleId>` / `constraint:<itemId>`. On edit (`updateMeal`), re-run B7/B8 per item and
  diff against live alerts for the meal (`[relatedType+relatedId]` per item): same `dedupKey` and same
  `messageParams` → keep untouched; outcome gone or item removed → soft-delete; changed params → soft-delete old +
  create new (`unread`).
- Meal delete/restore soft-deletes/restores its alerts in the same transaction. Stage-history changes never touch
  existing alerts (ARCHITECTURE §7).

**B10 — Exposure & evidence** (`domain/correlation/exposures.ts`, ADR-0009; consistent with spec 005 link
semantics). Exposure = a live meal containing the food with at least one item of that food where `percentEaten` is
absent or > 0 (one per meal). For each exposure:
- *Linked* if a live reaction has the meal in `mealIds` (no time limit — the user chose it). This is the **only**
  way a reaction counts (D18; ADR-0009 rev 3) — no timing-only attribution.
- Reactions with `notFoodRelated = true` (spec 005) never count.
Food detail v1 shows: n, last eaten, linked count k (with list), and
"By stage" (stage open at each exposure's `eatenAt`: n and k per stage). No percentages or baseline (spec 010).
Severity filter: none in v1 (all severities 0–10 count; spec 010 may add `minSeverity`).

**B11 — Derived daily numbers** (`domain/aggregates/daily-aggregates.ts`; never stored):
- `mealsCount(localDate)` = live meals on that `localDate` with `mealType ≠ 'drink'` and ≥ 1 item with
  `percentEaten` absent or > 0. Snacks count.
- `itemFluidMl` = if `!isFluid` → 0; if `unit` converts to ml (cup 240, tbsp 15, tsp 5, fl_oz 29.5735, ml 1) →
  `toMl(quantity, unit)`; else if `mlPerUnit` → `quantity × mlPerUnit`; else 0 and flagged `notCounted`. Then
  `× (percentEaten ?? 100) / 100`. `oz` is mass → 0 + `notCounted` (DATA_MODEL §1.3).
- `fluidAutoMl(localDate)` = Σ `itemFluidMl` over live meals of that day (all meal types). Effective daily fluids =
  `DailyHealth.fluidMlOverride ?? fluidAutoMl` (spec 006).
- `proteinG(localDate)` = Σ per item `(item.proteinG ?? derivedProtein) × (percentEaten ?? 100)/100`, where
  `derivedProtein = food.proteinGPerUnit × quantity` only when `item.unit === food.defaultUnit`, else 0. Same for
  fiber. (Inputs for metrics `nutrition.proteinG` / `nutrition.fiberG`, spec 009.)
- Display rounding: ml to the nearest 10 ml (or 0.5 fl oz) only at render.

**B12 — Repeat / log again.** "Repeat yesterday's <type>": the latest live meal with `localDate = today − 1` and
`mealType` = default type for now; hidden if none. `?repeat=<mealId>` prefills a new meal: items copied (new item ids; every item field copied), `mealType` from source, `eatenAt` = now, notes not copied; banner "Copied from <relative
day>'s <type>. Adjust if needed." Stage/constraint notes run for the new time. A repeat source that is soft-deleted or
unknown → open an empty form with no error.

**B13 — Edge cases.**
- Midnight: `localDate` from `eatenAt` + tz (ADR-0008); a 23:50 snack stays on its day.
- Travel/DST: stored tz kept; display shows entry zone when it differs (UX §7).
- Deleted food referenced by an item: history renders from the item's `foodName` snapshot; tapping opens the food
  detail (deleted foods show "This food was deleted" and no status chips).
- Offline: everything works; no network on the save path (privacy rule).
- No profile constraints → B8 returns none. Profile edits don't rewrite existing alerts.
- 30-item limit: the add chip row disables with "A meal can have up to 30 items."

## UX notes
Authoritative: `docs/ux/000-app-ui.md` §3.5 (FoodSearch, RecentChips, QuantityInput, PrepPicker, PercentEatenPicker,
AlertCard), §5 F3/F4/F8, §6.4 (Log meal, meal detail), §6.11 (Foods, food detail), §11 D-3, D-10, D-16, D-17, D-19.
Routes: `/log/meal/new` (`?type=drink`, `?repeat=<mealId>`), `/log/meal/:mealId`, `/log/meal/:mealId/edit`,
`/progress/foods`, `/progress/foods/:foodId`, `/progress/foods/:foodId/edit`, `/alerts`, `/alerts/:alertId`.
Deltas from the UX doc introduced by this spec (UX doc to be updated):
- PrepPicker gains an **"As is"** chip (first position) and preparation is required (Q-004-1).
- Food edit gains "Volume per unit (ml)" (DM-004-2) and a "Show hidden foods" toggle on `/progress/foods`.
- Foods list hides unused built-in foods unless "Include built-in foods" is on (AC32).
Screen-reader announcements per UX §8 ("Chicken broth added. 2 items.", "Note: not typical for the Soft foods stage.
You can still save.", "Lunch saved. 1 note saved.").

## Safety & privacy
- Stage and constraint notes are informative only, never block saving, never say "should", "safe", "unsafe",
  "avoid" (copy rules UX §9). Wording lives in `domain/alerts/messages.ts` and is reviewed.
- The app never sets `Food.tolerance` (AC34; DATA_MODEL invariant 8). Evidence is labeled as observation with sample
  size and the caveat (ADR-0009).
- Seed catalog carries only stage tags and constraint tags derived from D1 — no nutrition values.
- No network in this spec. Routes carry only UUIDs; food names/search text never in URLs, titles, logs
  (`health-data-privacy.md`).

## Technical Design
Architecture baseline: ARCHITECTURE §3 (layers), §6.1 (meal sequence), §7 (events), §9 (correlation), §10 (alert
pipeline), §11 (storage), §14 (budgets); ADR-0005, 0007, 0008, 0009, 0010, 0013.

**Domain (pure)**
| Module | Exports |
|---|---|
| `domain/schemas/food.ts`, `meal.ts`, `alert.ts` | `FoodSchema`, `MealSchema`, `MealItemSchema` (incl. DM-004 changes) |
| `domain/reference/seed-foods.ts` | `SEED_VERSION`, `SEED_FOODS: SeedFood[]` (fixed ids), previous-version values for B-seeding |
| `domain/reference/food-tags.ts`, `constraint-tags.ts`, `food-categories.ts`, `preparations.ts` | vocabularies (B8) |
| `domain/foods/normalize.ts` | `normalizeName(s)`, `singular(word)` |
| `domain/meals/default-meal-type.ts` | `defaultMealType(localTime: string): MealType` |
| `domain/units/convert.ts` | `toMl(q, unit): number \| null`, `parseQuantity(text): number \| null` |
| `domain/alerts/stage-rules.ts` | `rulesStageCheck(input): StageRuleResult` (B7) |
| `domain/alerts/constraint-match.ts` | `matchConstraints(food, constraints): ConstraintMatch[]` (B8) |
| `domain/alerts/messages.ts` | `renderAlertMessage(key, params)` |
| `domain/aggregates/daily-aggregates.ts` | `itemFluidMl`, `buildDailyAggregate(localDate, meals, foodsById, dailyHealth?)` (B11) |
| `domain/correlation/exposures.ts` | `foodEvidence(foodId, meals, reactions, stageEntries, windowMin): FoodEvidence` (B10) |

```ts
// illustrative
type StageRuleResult =
  | { outcome: 'none' | 'typical' | 'unknown' }
  | { outcome: 'not_typical'; ruleId: 'stage.npo_any_intake' | 'stage.earliest_after_current';
      messageKey: string; params: Record<string, string>; stageCode: StageCode };
interface FoodEvidence { n: number; lastEatenAt?: string; linked: { mealId: string; reactionIds: string[] }[];
  byStage: { stageCode: StageCode | 'none'; n: number; linked: number }[] }
```

**Repositories** (`repositories/dexie/`): `FoodsRepository` (`findLiveByKey(nameKey, brandKey)`, `listRecent(limit)`,
`listFavorites()`, `listAllLive()`, `getBySeedKey(key, {includeDeleted})`); `MealsRepository` (`listByLocalDate`,
`listBetween`, `listByFood`, base repo derives `foodIds`); `AlertsRepository` (`listForRelated(type, id)`,
`listUnread()`).

**Application services**
```ts
// illustrative
interface MealService {
  logMeal(draft: MealDraft): Promise<{ meal: Meal; alerts: Alert[] }>;          // one tx: foods + meal + alerts + food usage
  updateMeal(id: string, draft: MealDraft): Promise<{ meal: Meal; alerts: Alert[] }>; // B9 diff
  deleteMeal(id: string): Promise<void>; restoreMeal(id: string): Promise<void>;   // cascades to its alerts (soft)
  previewNotes(draft: MealDraft): ItemNote[];                                     // pure call for inline notes
}
interface FoodService {
  resolveOrCreate(name: string, brand?: string, template?: Partial<Food>): FoodResolution; // used inside logMeal tx
  setTolerance(foodId: string, t: Tolerance): Promise<{ previous: Pick<Food,'tolerance'|'toleranceUpdatedAt'> }>;
  update(foodId: string, patch: FoodEdit): Promise<Food>; setFavorite(id: string, on: boolean): Promise<void>;
  hide(id: string): Promise<void>; deleteIfUnused(id: string): Promise<void>;
}
interface FoodSeedService { ensureSeeds(): Promise<void> }                         // reconcile: app.started, import.completed
```
Transaction for `logMeal`: tables `foods, meals, alerts, changes`; order: resolve foods → build meal (derive
`localDate`, `foodIds`, snapshot `mlPerUnit`) → `MealSchema.parse` → rules (B7/B8) → put foods/meal/alerts → update
`lastUsedAt`/`useCount` → commit → emit `meal.saved {id, localDate}`. Inline notes call the same pure functions via
`previewNotes`, so preview and stored alert are identical.

**Events** (ADR-0010): emits `meal.saved | meal.deleted | meal.restored` (ids + `localDate` only),
`food.toleranceChanged {foodId}`. Handlers elsewhere: goals re-evaluate (009), AI refine (011). No new event types.

**Feature slices**: `features/meals` (MealForm, ItemRow, RepeatChip, hooks `useMealDraft`, `useFoodSearch`,
`useItemNotes`), `features/foods` (FoodsList, FoodDetail, FoodEdit, `useFoodEvidence`), `features/alerts` (inbox; shared
with 005). Module registry: `meals` (required) contributes routes, Quick-add tiles Meal/Drink, Today tally tiles, and
`exportTables: ['foods','meals']`.

**Performance**: save < 100 ms (single tx, no network); search < 30 ms; food evidence for one food over 2 years
< 50 ms (index `*foodIds` + reactions by `*mealIds` and `observedAt` range).

## Test plan
| ID | Level | Case | ACs |
|---|---|---|---|
| T1 | Unit | `defaultMealType` boundaries 04:59/05:00/10:29/10:30/14:29/14:30/16:59/17:00/20:59/21:00 | AC1 |
| T2 | RTL | Meal form defaults, Save disabled reason | AC1 |
| T3 | E2E (390×844) | Add → Meal → recent chip → Save = 4 taps; item has last-used values | AC2, AC28 |
| T4 | E2E | Quick-add Repeat chip → Save = 3 taps; new item ids; `eatenAt` now | AC3 |
| T5 | E2E | ⋯ Log again → Save | AC4 |
| T6 | Service | new food + meal in one tx; abort mid-tx leaves neither | AC5 |
| T7 | RTL + service | Discard draft → no Food created | AC6 |
| T8 | Unit + RTL | `normalizeName` cases (case, diacritics, punctuation); exact match hides "+ Add" | AC7 |
| T9 | Repo + perf | `foodIds` derived; `localDate` derived; save < 100 ms ×3 CI on 2-year dataset | AC8 |
| T10 | RTL | Drink mode title, type, fluid-only recents, `isFluid` default | AC9 |
| T11 | RTL | Item fields render, unit More sheet groups, stepper steps | AC10 |
| T12 | RTL | "Other" requires text → `preparationOther` | AC11 |
| T13 | RTL | New food without prep → reason + focus | AC12 |
| T14 | Unit | `parseQuantity` ("1/2", "1.5", "¾", "0", "-1", "abc", "10001") | AC13 |
| T15 | RTL + unit | protein placeholder vs stored override; aggregate uses override | AC14, AC43 |
| T16 | Service | branded food resolve/create copies template fields | AC15 |
| T17 | Unit | `rulesStageCheck` table: each stage × earliestStage (7×7), npo, unknown, no stage, pureed/fried modifiers | AC16, AC19, AC20, AC21 |
| T18 | Service | Alert fields exactly as AC17; dedupKey; `refinementStatus: 'not_applicable'` | AC17 |
| T19 | RTL + service | remove item before save → no alert | AC18 |
| T20 | Unit | `matchConstraints`: tag map, direct tag, name whole-word, plural, preferences ignore name match, no constraints | AC22, AC23 |
| T21 | Service | backdated meal uses `stageAt(eatenAt)` across a history boundary (DST day fixture) | AC24 |
| T22 | Service | edit diff: keep / soft-delete / replace alerts | AC25 |
| T23 | Service | delete + restore cascades to alerts in one tx; change-log rows | AC26 |
| T24 | Service | `dietStage.changed` leaves alerts untouched | AC27 |
| T25 | Repo + RTL | recents order/limit 12, hidden excluded, favorites | AC28, AC29, AC30 |
| T26 | Service | `lastUsedAt`/`useCount` on create/edit/delete/restore | AC31 |
| T27 | RTL | Foods list inclusion rule, filters, sorts, built-in toggle | AC32 |
| T28 | Service + RTL | `setTolerance` + Undo; event after commit | AC33 |
| T29 | Service | tolerance unchanged by logMeal, import (007 fixture), seed update | AC34 |
| T30 | Unit | `foodEvidence`: linked only (a reaction inside the window but linked to another meal or not-food-related is excluded), `percentEaten = 0` excluded, deleted meal/reaction ignored, by-stage | AC35 |
| T31 | RTL | n < 3 copy; ≥ 3 Not tried prompt; caveat always visible | AC36, AC37 |
| T32 | RTL + service | food edit fields; rename collision; delete vs hide | AC38, AC39, AC40 |
| T33 | Unit | `mealsCount`, `itemFluidMl` (all units, `mlPerUnit`, `oz` mass, percentEaten), `fluidAutoMl` | AC41, AC42 |
| T34 | Service | no stored aggregate fields after edits (schema has none; snapshot diff) | AC43 |
| T35 | E2E | draft restore after reload | AC44 |
| T36 | Service + RTL | simulated write failure keeps draft, calm banner, console spy has no data | AC45 |
| T37 | Unit | seeding: insert, user-edit preserved on seed bump, deleted seed not resurrected, fixed ids | DM-004-7 |
| T38 | Export | golden v1 fixture round-trip includes DM-004 fields | Export impact |
| T39 | E2E offline | log meal with `context.setOffline(true)`; no non-origin request | Safety |

## Open questions
| # | Question | Owner | Resolution |
|---|---|---|---|
| Q2 (grill) | Seed catalog content | spec 004 | **Proposed**: 52-row list above derived from D1; † rows by exclusion need confirmation (Q-004-2). |
| Q5 (grill) | Constraints in v1 stage notes? | spec 004 | **Proposed yes**: separate `constraint.match` Alert, rule B8. |
| Q-004-1 | **Conflict**: UX says preparation optional ("—"); DATA_MODEL says required. Kept required (data wins) + added `as_is` and smart defaults; a brand-new food needs one prep tap (already in UX's 7-tap path). Alternative: make `preparation` optional (DATA_MODEL change + `StageCheckInput` change). | User / architect | **Architect:** preparation stays required with `as_is` (DATA_MODEL §3.6); user may still reopen. **User decision 2026-12-23:** `as_is` is chosen automatically when a food has no preparation yet, because Save looked broken on the phone. |
| Q-004-2 | Confirm the † "Regular" seed foods (raw apple, salad, raw carrots, whole-wheat bread, brown rice, popcorn, nuts, whole beans) and the isFluid choices (gelatin/ice pop = fluid; ice cream/pudding = not fluid). | User | |
| Q-004-3 | Preparation modifiers (pureed → typical at Pureed; fried → Regular). Keep, drop, or extend (e.g. raw)? | User | Proposed: keep both |
| Q-004-4 | Linear order puts Low-residue after Soft; refined bread at Soft yields a note. Acceptable, or should Low-residue be a branch with its own accept list? | User | Proposed: linear for v1 |
| Q-004-5 | **Conflict with ADR-0009**: "timed" includes `mealIds = []` with `linkUnsure = false`; UX D-15 defines that as "Not food-related". Proposed: exclude not-food-related from evidence; ADR-0009 amendment by architect; spec 010 inherits. | Architect | **Superseded 2026-10-24 (D18):** timed matching removed entirely; evidence uses explicit links only (ADR-0009 rev 3). |
| Q-004-6 | Should a "Didn't eat it" (0 %) chip exist? Schema allows 0 = not an exposure; UX offers ¼–All only. | User | Proposed: not in v1 |
| Q-004-7 | ADR-0005 marks `unknown` rule outcomes `pending` for AI; v1 creates no Alert for `unknown`. Spec 011 to decide whether it creates refinement records for unknown foods. | spec 011 | |
| Q-004-8 | Brand entry creates a separate Food (DATA_MODEL §3.4) → evidence splits by brand. OK for v1, with spec 010 offering grouping? | User / spec 010 | |
| Q-004-9 | A `constraint.match` note with three lists of ≥ 3 matched 60-char entries renders 671 chars, above the 600-char `Alert.message` limit (found in plan 004-B4). | User | **User decision 2026-10-25:** trim the rendered note to 600 characters when the alert is created (plan 004-C5). |
| Q-004-10 | §B8 singularizes the constraint before matching, so "seeds" never matches the `seeds` tag (found in plan 004-B4). | User | **User decision 2026-10-25:** match the constraint as typed **and** its singular form (steps 1–3). |
| Q-004-11 | A food the user creates before the first seeding (e.g. types "Water" on first launch) has the same `nameKey` as a seed row; inserting the seed would leave two live "Water" foods (review 004 S-2). | User | **User decision 2026-10-26:** skip inserting the seed while a live user food with the same `nameKey` and no brand exists; the user's food keeps its settings and no `seedKey` is attached. |
