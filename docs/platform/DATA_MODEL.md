# HealthTracker — Data Model
Updated: 2026-11-03 (rev 2: folds in DATA_MODEL changes from specs 001–011; spec 006 implemented; owner `agent-architect`) ·
Dexie schema version: 1 (v2 planned with spec 011) · exportVersion: 1

> Source of truth at runtime = Zod schemas in `src/domain/schemas/`. This doc must match them.
> §3.4–3.6, §3.12, §2 (preparations, categories, tags, seed foods) and the `meta` key `seedVersion` were checked against
> `food.ts`, `meal.ts`, `alert.ts`, `domain/reference/*` and `repositories/types.ts` with spec 004 (2026-10-26) and match;
> DM-004-1..7 are part of Dexie v1 / `exportVersion 1` (no migration). `MealItem.mlPerUnit` is accepted only on
> count units (piece/serving/bites/sips), matching where it is snapshotted.
> §3.1, §3.2 (`dayCounters`) and the §3.13 `meta` keys `onboardingStep` / `ui.dismissedCards` were checked against
> `patient-profile.ts`, `settings.ts` and `repositories/types.ts` with spec 002 (2026-10-24) and match.
> §3.9 (DailyHealth, DM-006-1..3), §2 (Bristol types, ostomy consistency codes) and the §3.13 `meta` key
> `lastCheckInEvalAt` were checked against `daily-health.ts`, `domain/reference/bristol.ts`, `ostomy.ts` and
> `repositories/types.ts` with spec 006 (2026-11-03) and match; part of Dexie v1 / `exportVersion 1` (no migration).
> `sleepQuality` is 1–4 (DM-006-1): spec 009's `sleep.quality` metric must use that scale.
> Binding inputs: `.claude/rules/data-model.md`, `docs/discovery/grill-notes.md` (D1–D16), ADR-0003/0007/0008/0013.
> Specs may refine field details (marked **[spec NNN]**); changes to keys, indexes, or meanings need an ADR or a
> spec Technical Design section and a migration.
>
> **Pre-release rule:** every change listed here lands in the v1 Zod baseline before Dexie v1 / `exportVersion 1`
> ships, so none needs a migration. After first release, any change follows ADR-0006/0011 (importer step + golden file,
> and a Dexie upgrade if an index changes).

## 1. Conventions

### 1.1 Primitive types
| Type | Format | Zod sketch |
|---|---|---|
| `Uuid` | UUID v4 | `z.string().uuid()` |
| `Instant` | ISO 8601 UTC with ms, `Z` suffix | `z.string().datetime({ offset: false, precision: 3 })` |
| `LocalDate` | `YYYY-MM-DD` (calendar date in the user's zone) | `z.string().regex(/^\d{4}-\d{2}-\d{2}$/)` + valid date |
| `IanaTz` | e.g. `America/Chicago` | string validated with `Intl.DateTimeFormat(undefined,{timeZone})` |
| `Score10` | integer 0–10 | `z.number().int().min(0).max(10)` |
| `Code` | lowercase snake_case code from a reference list | enum or `z.string().regex(/^[a-z0-9_.:-]+$/)` |

Text limits (all trimmed): names ≤ 120 chars, notes ≤ 2,000 chars, message ≤ 600 chars.
Entity schemas are **strict** (unknown keys rejected) — import relies on this (spec 007, ADR-0006).

### 1.2 Common fields — every user-data entity
| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | `Uuid` | ✔ | singleton exceptions noted per entity; seed foods use fixed UUIDs (§3.4) |
| `createdAt` | `Instant` | ✔ | set by base repository on insert |
| `updatedAt` | `Instant` | ✔ | set by base repository on every write; LWW key |
| `tz` | `IanaTz` | ✔ | device zone at creation (or at edit of the primary instant) |
| `deletedAt` | `Instant` | – | soft delete; absent = live |
| `schemaVersion` | int ≥ 1 | ✔ | entity shape version; bumped by migrations |

Timed entities (`Meal`, `Reaction`, `ExerciseSession`) also carry `localDate: LocalDate`, derived from their primary
instant + `tz` by `domain/dates/local-date.ts` at write time (never user-entered, recomputed on edit and on import).

### 1.3 Unit enums (`domain/reference/units.ts`)
| Enum | Values |
|---|---|
| `QuantityUnit` | `cup, tbsp, tsp, oz, fl_oz, g, ml, piece, serving, bites, sips` |
| `WeightUnit` | `kg, lb` |
| `TemperatureUnit` | `c, f` |
| `DistanceUnit` | `m, km, mi` |
| `FluidDisplayUnit` | `ml, fl_oz` (display preference only; derived fluids are always ml) |

Convertible to ml: `cup` (240), `tbsp` (15), `tsp` (5), `fl_oz` (29.5735), `ml` (1). `oz` is **mass** (28.3495 g).
`piece, serving, bites, sips` contribute ml only via `mlPerUnit` (§3.4/§3.6, spec 004); `g` and `oz` never count as
fluid (item flagged `notCounted`). Conversions live only in `domain/units/convert.ts`.

## 2. Reference data (code, not database — ADR-0013)

| Reference | File | Keys |
|---|---|---|
| DietStage | `domain/reference/diet-stages.ts` | `npo, clear_liquid, full_liquid, pureed, soft, low_residue, regular`, `order` 1–7, label/description/keyFoods/purpose keys (D1) |
| Symptom | `domain/reference/symptoms.ts` | groups `upper_gi, lower_gi, pain_site, systemic`; codes per spec 005: `upper_gi.{nausea,vomiting,reflux,early_fullness,low_appetite}`, `lower_gi.{bloating,gas,cramping,diarrhea,constipation,urgency,lars_clustering}`, `pain_site.{abdominal_pain,incision_pain,bleeding}`, `systemic.{fatigue,dizziness,dumping,fever}` — `pain_site.bleeding` confirmed by the user 2026-10-24 (grill D17; Q-UX-5 resolved) |
| PainLocation | `domain/reference/symptoms.ts` | `upper_abdomen, lower_center, lower_left, lower_right, incision, stoma, rectal, back, other` (`stoma` shown only with ostomy module) |
| ExercisePreset | `domain/reference/exercise-presets.ts` | `walk, pt, stretching, stairs, breathing, custom` |
| ExerciseFeltTag | `domain/reference/exercise-presets.ts` | `good, tired, sore, short_of_breath` (spec 008) |
| Procedure | `domain/reference/procedures.ts` | `lar, colectomy, apr, whipple, hysterectomy, other` |
| CareTeamRole (presets) | `features/profile/strings.ts` | `surgeon, oncologist, nurse, dietitian, gp` (stored in `role`, else free text) |
| Preparation | `domain/reference/preparations.ts` | `as_is, raw, boiled, steamed, baked, fried, grilled, pureed, other` (`as_is` added by spec 004) |
| FoodCategory | `domain/reference/food-categories.ts` | `beverage, broth_soup, dairy, lean_protein, legume, refined_grain, whole_grain, fruit, vegetable, fat, sweet, supplement, other` |
| FoodTag | `domain/reference/food-tags.ts` | `lactose, dairy, gluten, egg, soy, peanut, tree_nut, sesame, fish, shellfish, meat, poultry, honey, caffeine, alcohol, spicy, carbonated, high_fiber, high_fat, high_sugar, seeds, skin`, or `custom:<slug>` |
| Constraint → tag map | `domain/reference/constraint-tags.ts` | spec 004 B8 |
| Seed foods | `domain/reference/seed-foods.ts` | `SEED_VERSION`, rows with fixed UUIDs + `seedKey` (spec 004) |
| Bristol / ostomy consistency | `domain/reference/bristol.ts`, `ostomy.ts` | 1–7; `liquid, thick_liquid, paste, formed` |
| MealType | schema enum | `breakfast, lunch, dinner, snack, drink` |

The database stores only codes; labels are resolved at render time (localization-ready). Codes are persistent
contracts: adding is free, renaming/removing needs a migration.

## 3. Entities

### 3.1 PatientProfile (singleton) — table `profile`
`id` is the fixed string `"patient-profile"`. Created by onboarding (spec 002); every setup step is skippable, so the
clinical fields are **optional** (ruling on OQ-002-1).

| Field | Type | Req | Validation / notes |
|---|---|---|---|
| `procedureType` | `Procedure` | – | |
| `procedureOther` | string 1–120 | iff `other` | required iff `procedureType = other` |
| `surgeryDate` | `LocalDate` | – | ≤ today (checked in the service against the injected clock) |
| `dischargeDate` | `LocalDate` | – | ≥ `surgeryDate` when both present |
| `ostomy` | `none \| colostomy \| ileostomy` | – | absent = not answered (bowel module default) |
| `ostomyTemporary` | boolean | – | only when `ostomy ≠ none` |
| `plannedReversalDate` | `LocalDate` | – | only when `ostomyTemporary`; ≥ `surgeryDate` when both present |
| `allergies` | string[] (≤ 50, each 1–60) | ✔ (default `[]`) | suggestion codes or free text; dedupe by `normalize()` |
| `intolerances` | string[] | ✔ (default `[]`) | e.g. `lactose` |
| `preferences` | string[] | ✔ (default `[]`) | e.g. `vegetarian` |
| `careTeam` | `CareTeamMember[]` ≤ 20 | ✔ (default `[]`) | array order = display order |
| `onboardingCompletedAt` | `Instant` | – | set at end of setup |

`CareTeamMember`: `{ id: Uuid; name: 1–80; role: 1–60 (preset code or free text); phone: 3–30, /^[0-9+()\-\s]+$/,
≥ 3 digits }`.

### 3.2 Settings (singleton) — table `settings`
`id` = `"settings"`. Exported (never holds secrets). All fields have schema defaults so older envelopes import.

| Field | Type | Default | Notes |
|---|---|---|---|
| `units` | `{ weight; temperature; fluid; distance }` | locale-based | display only |
| `theme` | `system \| light \| dark` | `system` | spec 001 |
| `dayCounters` | `{ sinceSurgery: boolean; atHome: boolean }` | `{true, true}` | spec 002 |
| `reactionWindowMinutes` | int 60–1440 | 360 | UI offers 240/360/480/720 (spec 005); other values stay valid on import |
| `hiddenSymptomCodes` | `Code[]` | `[]` | built-in codes or `custom:<id>` (spec 005) |
| `modules` | `Partial<Record<ModuleId, boolean>>` | `{}` | overrides of profile-derived defaults; **`ai-notes` key ignored** (see `ai.enabled`) |
| `ai` | `{ enabled: boolean; consentAcceptedAt?: Instant; consentVersion?: int ≥ 1; sendConstraints: boolean; modelOverride?: string ≤ 80 }` | `{enabled:false, sendConstraints:false}` | `ai.enabled` is the single runtime switch for the `ai-notes` module (spec 011); key lives in `secrets` |
| `firstDayOfWeek` | `0–6` | locale | weekly report buckets |

### 3.3 DietStageEntry — table `dietStageEntries`
| Field | Type | Req | Validation / notes |
|---|---|---|---|
| `stageCode` | `StageCode` | ✔ | not editable in v1 UI (delete + change instead) |
| `startedAt` | `Instant` | ✔ | ≤ now; past date → first instant of that local date (spec 003) |
| `endedAt` | `Instant` | – | > `startedAt`; = successor's `startedAt`; absent = current |
| `direction` | `start \| advance \| regress \| change` | ✔ | **always derived** from predecessor's order (`=` → `change`); no user override |
| `notes` | string ≤ 2,000 | – | |

Invariants (repository, one tx): **zero live entries until the first stage is set; thereafter exactly one live entry
without `endedAt`**; live entries are contiguous and non-overlapping; the only live entry can't be deleted. Any stage may
follow any stage (D1). Indexes: `startedAt`, `updatedAt`. Meals do **not** store a stage: "stage at meal" is derived with
`domain/diet/stage-at.ts`; Alerts snapshot `stageCode` (ruling, ARCHITECTURE §12).

### 3.4 Food — table `foods`
| Field | Type | Req | Validation / notes |
|---|---|---|---|
| `name` | string 1–120 | ✔ | |
| `nameKey` | string | ✔ | `normalizeName(name)`; indexed |
| `brand` | string ≤ 80 | – | brand-specific foods are separate rows |
| `category` | `FoodCategory` | – | |
| `tags` | `FoodTag[]` | ✔ (default `[]`) | codes or `custom:<slug>` |
| `defaultUnit` | `QuantityUnit` | ✔ | |
| `defaultQuantity` | number > 0 | – | |
| `defaultPreparation` | `Preparation` | – | |
| `isFluidDefault` | boolean | ✔ | |
| `mlPerUnit` | number > 0, ≤ 2,000 | – | only when `defaultUnit ∈ {piece, serving, bites, sips}` (spec 004) |
| `earliestStage` | `StageCode` | – | absent = unknown |
| `proteinGPerUnit` | number ≥ 0 | – | user-entered; per `defaultUnit` |
| `fiberGPerUnit` | number ≥ 0 | – | user-entered; per `defaultUnit` |
| `tolerance` | `tolerated \| caution \| avoid \| not_tried` | ✔ | user-set only; default `not_tried`; indexed |
| `toleranceUpdatedAt` | `Instant` | – | |
| `isFavorite` | boolean | ✔ | default false |
| `hiddenAt` | `Instant` | – | "Hide from recents and search"; absent = visible; not indexed (spec 004) |
| `lastUsedAt` | `Instant` | – | indexed (recents) |
| `useCount` | int ≥ 0 | ✔ | |
| `seedKey` | string | – | seed rows only; indexed. Seed rows use **fixed UUIDs** from `seed-foods.ts` so merge doesn't duplicate them |
| `nutritionSource` | `{ provider; ref; retrievedAt }` | – | **future** |

Uniqueness of `(nameKey, brandKey)` among live foods is enforced by `FoodService.resolveOrCreate` (matching a hidden
food un-hides it). Seeding never touches `tolerance, isFavorite, hiddenAt, useCount, lastUsedAt`; soft-deleted seed rows
are never resurrected.

### 3.5 Meal (aggregate root) — table `meals`
| Field | Type | Req | Validation / notes |
|---|---|---|---|
| `eatenAt` | `Instant` | ✔ | ≤ now + 5 min; indexed |
| `localDate` | `LocalDate` | ✔ | derived; indexed |
| `mealType` | `MealType` | ✔ | |
| `items` | `MealItem[]` | ✔ | 1–30 |
| `foodIds` | `Uuid[]` | ✔ | derived; multiEntry index `*foodIds` |
| `notes` | string ≤ 2,000 | – | |

### 3.6 MealItem (embedded — ADR-0007)
| Field | Type | Req | Validation / notes |
|---|---|---|---|
| `id` | `Uuid` | ✔ | stable within the meal |
| `foodId` | `Uuid` | ✔ | every item links a Food |
| `foodName` | string 1–120 | ✔ | snapshot |
| `brand` | string ≤ 80 | – | snapshot |
| `preparation` | `Preparation` | ✔ | stays required; `as_is` covers ready-to-eat/drinks |
| `preparationOther` | string ≤ 60 | iff `other` | |
| `quantity` | number > 0, ≤ 10,000 | ✔ | |
| `unit` | `QuantityUnit` | ✔ | |
| `percentEaten` | int 0–100 | – | UI offers 25/50/75/100; absent = 100; `0` = not an exposure |
| `proteinG` | number ≥ 0 | – | manual; else derived from food when `unit === food.defaultUnit` |
| `fiberG` | number ≥ 0 | – | as above |
| `isFluid` | boolean | ✔ | |
| `mlPerUnit` | number > 0, ≤ 2,000 | – | snapshot of `Food.mlPerUnit` when unit is non-volume and equals `food.defaultUnit`; count units only (spec 004) |

Derived (never stored): item fluid ml per spec 004 B11.

### 3.7 Reaction — table `reactions`
| Field | Type | Req | Validation / notes |
|---|---|---|---|
| `observedAt` | `Instant` | ✔ | ≤ now + 5 min; indexed |
| `localDate` | `LocalDate` | ✔ | derived; indexed |
| `mealIds` | `Uuid[]` | ✔ | 0–10, distinct; multiEntry index; 1–10 unless `notFoodRelated` |
| `notFoodRelated` | boolean | ✔ | `notFoodRelated ⇔ mealIds = []` (replaces `linkUnsure`, grill D18 — "Not sure" removed; pre-release, no migration) |
| `symptomCode` | `Code` | ✔ | built-in or `custom:<CustomSymptom.id>` |
| `symptomGroup` | symptom group | ✔ | must match the code's group |
| `severity` | `Score10` | ✔ | |
| `painLocation` | `PainLocation` | – | only for `pain_site.*` (incl. bleeding location; name kept — ruling on Q-005-4) |
| `vomitCount` | int 1–50 | – | only when `symptomCode = upper_gi.vomiting` (spec 005) |
| `entryGroupId` | `Uuid` | – | shared by members when ≥ 2 symptoms are saved together; not indexed (spec 005) |
| `onsetMinutes` | int 0–10,080 | – | computed from the most recent linked meal (omitted if larger or not food-related); display data only |
| `durationMinutes` | int 0–10,080 | – | |
| `notes` | string ≤ 2,000 | – | |

**Link states** (`domain/reactions/link-state.ts`): *linked* (`mealIds` non-empty, `!notFoodRelated`) · *not
food-related* (`[]`, `notFoodRelated`). There is no "unsure" state (D18): the form requires one of the two. Only
explicit links count toward food evidence, correlation and reintroduction resets (ADR-0009 rev 3).

**Implemented (spec 005, 2026-10-26):** DM-005-1..8 land in Dexie v1 / `exportVersion` 1 with no migration
(pre-release, non-indexed): `entryGroupId?`, `vomitCount?` (1–50, vomiting only), `pain_site.bleeding`, the 9
`PainLocation` codes (`painLocation` also holds the bleeding location — architect ruling on Q-005-4),
`Settings.hiddenSymptomCodes` (default `[]`), the `.superRefine` link/meal-id/location/count rules, the linking window
UI values 240/360/480/720 (schema range 60–1440 kept), and `notFoodRelated` replacing `linkUnsure`. Schemas:
`src/domain/schemas/reaction.ts` (`ReactionSchema`, clock-bound `reactionSchemaAt(now)` for `observedAt ≤ now + 5 min`),
`custom-symptom.ts`; codes in `src/domain/reference/symptoms.ts`. `localDate` is derived by `ReactionService`.

**Principle — no placeholder answers for required choices (D18):** a required classification is never stored as
"unknown" / "not sure"; the UI withholds Save until a real choice is made. Optional fields simply stay absent.

### 3.8 CustomSymptom — table `customSymptoms`
| Field | Type | Req | Notes |
|---|---|---|---|
| `name` | string 1–60 | ✔ | unique vs live custom symptoms and built-in labels |
| `nameKey` | string | ✔ | indexed |
| `group` | symptom group | ✔ | fixed at creation |

### 3.9 DailyHealth — table `dailyHealth`
One live row per `localDate` (repository upsert revives a tombstone for the same date). At least one field besides
common fields and `localDate` must be present (`notes` alone counts); a patch that empties the row soft-deletes it.

| Field | Type | Req | Validation / notes |
|---|---|---|---|
| `localDate` | `LocalDate` | ✔ | ≤ today; indexed |
| `overall`, `energy`, `pain`, `mood`, `appetite` | `Score10` | – | |
| `sleepHours` | number 0–24, step 0.25 | – | |
| `sleepQuality` | int **1–4** | – | 1 Poor · 2 Fair · 3 Good · 4 Very good (spec 006) |
| `bmCount` | int 0–30 | – | |
| `bristolType` | int 1–7 | – | absent when `bmCount = 0` |
| `gasPassed` | boolean | – | absent = not answered |
| `ostomyOutput` | `{ emptyings?: 0–30; volumeMl?: 0–5000; consistency?: liquid \| thick_liquid \| paste \| formed }` | – | omitted when all sub-fields absent |
| `weight` | `{ value; unit: WeightUnit }` | – | 20–300 kg equivalent, 1 decimal |
| `temperature` | `{ value; unit: TemperatureUnit }` | – | 34–43 °C equivalent, 1 decimal |
| `fluidMlOverride` | int 0–10,000 | – | effective fluids = override ?? computed auto-sum |
| `notes` | string ≤ 2,000 | – | |

### 3.10 ExerciseSession (v2) — table `exerciseSessions`
| Field | Type | Req | Validation / notes |
|---|---|---|---|
| `startedAt` | `Instant` | ✔ | ≤ now + 5 min; indexed |
| `localDate` | `LocalDate` | ✔ | derived; indexed |
| `activity` | `ExercisePreset` | ✔ | |
| `customActivity` | string 1–60 | iff `custom` | forbidden otherwise |
| `durationMinutes` | int 1–600 | ✔ | |
| `intensity` | int 1–5 | ✔ | |
| `steps` | int 0–100,000 | – | |
| `distance` | `{ value: >0 ≤1000; unit: DistanceUnit }` | – | |
| `painDuring`, `painAfter` | `Score10` | – | |
| `feltTags` | `ExerciseFeltTag[]` ≤ 4, unique | – | spec 008 |
| `feltNotes` | string ≤ 2,000 | – | |
| `source` | `manual` (future `import:<provider>`) | ✔ | |
| `externalId` | string | – | future import dedupe |

### 3.11 Goal (v2) — table `goals`
| Field | Type | Req | Validation / notes |
|---|---|---|---|
| `title` | string 1–120 | ✔ | |
| `type` | `habit_target \| symptom_free_streak \| food_reintroduction \| milestone` | ✔ | UX category |
| `rule` | `GoalRule` | ✔ | below |
| `startDate` | `LocalDate` | ✔ | `[surgeryDate ?? today−365, today+365]` |
| `endDate` | `LocalDate` | – | ≥ `startDate` |
| `status` | `active \| pending_confirmation \| met \| missed \| paused` | ✔ | indexed |
| `statusChangedAt` | `Instant` | ✔ | |
| `metAt` | `Instant` | – | only on user confirmation |
| `evidenceIds` | `{ entity: EvidenceEntity; id: Uuid }[]` ≤ 200 | ✔ (default `[]`) | `EvidenceEntity = meals \| reactions \| dailyHealth \| exerciseSessions \| dietStageEntries` |
| `declinedAt` | `Instant` | – | "Not yet" — suppresses re-prompt for the same evidence (spec 009) |
| `evidenceReviewedAt` | `Instant` | – | "Keep as met" after evidence changed |
| `endedBy` | `window \| user` | – | with `status = missed` |
| `archivedAt` | `Instant` | – | archived goals aren't evaluated or listed by default |
| `lastEvaluatedAt` | `Instant` | – | |
| `lastProgress` | `{ current; target }` | – | |
| `notes` | string ≤ 2,000 | – | |

```ts
type Comparator = 'gte' | 'lte' | 'gt' | 'lt' | 'eq';
type GoalRule =
  | { kind: 'days_meeting'; metricId: string; params: unknown; comparator: Comparator; target: number; requiredDays: number; windowDays: number }
  | { kind: 'every_day';    metricId: string; params: unknown; comparator: Comparator; target: number; days?: number }
  | { kind: 'streak';       metricId: string; params: unknown; comparator: Comparator; target: number; days: number }
  | { kind: 'count';        metricId: string; params: unknown; target: number }
  | { kind: 'reach';        metricId: string; params: unknown; comparator: Comparator; target: number };
```
Refinements (spec 009): `1 ≤ requiredDays ≤ windowDays ≤ 31`; `every_day.days` 1–365 or absent only with `endDate`;
`streak.days` 1–365; `count.target` int 1–50; `params` pass the metric's `paramsSchema`; `count` ⇔ `period` metrics,
`reach` ⇔ `point` metrics, other kinds ⇔ `daily` metrics; `reach` on `diet.stageOrder` ⇒ `comparator = 'gte'` and
`target` = a `DietStage.order` 1–7 (met at stage X or any later stage, grill D17). Unknown `metricId` (newer export) is
preserved and shown "unavailable". Goal semantics fixed 2026-10-24 (grill D17, spec 009): `streak` counts logged days
only; `count` on `food.cleanExposures` = current run of consecutive clean exposures (in a row).

### 3.12 Alert — table `alerts`
| Field | Type | Req | Validation / notes |
|---|---|---|---|
| `kind` | `stage_note \| red_flag` | ✔ | indexed |
| `source` | `rules \| ai \| static` | ✔ | `red_flag` ⇔ `static` |
| `status` | `unread \| read \| dismissed` | ✔ | indexed |
| `readAt` | `Instant` | – | |
| `message` | string ≤ 600 | ✔ | rendered snapshot |
| `messageKey`, `messageParams` | string, `Record<string,string>` | – | absent for AI text |
| `relatedType` | `meal_item \| meal \| reaction \| daily_health \| day \| exercise_session` | ✔ | `exercise_session` only if spec 008 OQ-1 = yes |
| `relatedId` | string | ✔ | id, or `LocalDate` for `day` |
| `relatedParentId` | `Uuid` | – | meal id for `meal_item` |
| `stageCode` | `StageCode` | – | snapshot at check time; never re-evaluated |
| `ruleId` | string | – | `stage.npo_any_intake`, `stage.earliest_after_current`, `constraint.match`, `stage.ai_refined`, `redflag.*` |
| `dedupKey` | string | ✔ | `stage:<itemId>:<ruleId>`, `constraint:<itemId>`, `ai:<ruleAlertId>`, `redflag.<rule>:<localDate>` |
| `supersedesId` | `Uuid` | – | AI alert → rule alert |
| `aiModel` | string ≤ 80 | – | only when `source = ai` (spec 011) |
| `refinementStatus` | `pending \| done \| failed \| skipped \| not_applicable` | – | rule stage notes; indexed. `pending` only if AI was available (or AI on but offline) at creation, else `skipped`; `not_applicable` for constraint notes, typical outcomes, and all v1 alerts |
| `refinementAttempts` | int 0–3 | – | |

**Ownership (ADR-0003 rev):** an Alert is an owned dependent of its related entry. Soft-deleting the entry (or its
parent meal) soft-deletes its live alerts in the same transaction with the **same `deletedAt`**; restoring the entry
restores exactly the alerts carrying that `deletedAt`.

### 3.13 Infrastructure tables (not user records; never exported)
| Table | Key | Shape | Purpose |
|---|---|---|---|
| `changes` | `++seq` | `{ seq; entity; entityId; op: put \| delete \| restore; at; deviceId }` | change log, same tx as the write |
| `meta` | `key` | `{ key; value }` | see keys below |
| `drafts` | `key` | `{ key; formId; data; updatedAt }` | one draft per form key (e.g. `form:meal-new`, `form:meal-edit:<id>`, `setup-<step>`); deleted on save/discard; **no age-based purge** (ruling); an edit draft whose entity was deleted is discarded when opened; cleared by Delete all |
| `secrets` | `key` | `{ key: anthropic_api_key \| wrap_key; value; iv? }` | ADR-0012 |
| `backups` | `id` | `{ id; createdAt; reason: pre_migration \| pre_import; fromDbVersion; label?; payload: ExportEnvelope }` | ring of 2 |
| `aiNoteCache` | `key` | `{ key: sha256(canonical StageCheckInput + model); result: { assessment; note }; createdAt }` | **Dexie v2** (spec 011); TTL 30 days, ≤ 500 rows; cleared on Remove key / Delete all |

`meta` keys: `deviceId`, `dbCreatedAt`, `storagePersisted`, `migrationLog[] {from,to,at,ok}` (001); `onboardingStep`
0–5, `ui.dismissedCards[]` (002); `seedVersion` (004); `lastCheckInEvalAt` (006); `lastExportAt` = last **successful
JSON** export, `lastImportAt` (007); `aiStatus {keyState: untested|ok|rejected, lastCheckedAt?, cooldownUntil?}`,
`aiUsage {hourStarts[], day, dayCount}` (011).

## 4. Dexie schema

```ts
// illustrative — src/db/versions/v1.ts
export const stores = {
  profile:          'id, updatedAt',
  settings:         'id',
  dietStageEntries: 'id, startedAt, updatedAt',
  foods:            'id, nameKey, tolerance, lastUsedAt, seedKey, updatedAt',
  meals:            'id, eatenAt, localDate, *foodIds, updatedAt',
  reactions:        'id, observedAt, localDate, *mealIds, updatedAt',
  customSymptoms:   'id, nameKey, updatedAt',
  dailyHealth:      'id, localDate, updatedAt',
  exerciseSessions: 'id, startedAt, localDate, updatedAt',
  goals:            'id, status, updatedAt',
  alerts:           'id, createdAt, status, kind, refinementStatus, [relatedType+relatedId], updatedAt',
  changes:          '++seq, [entity+entityId], at',
  meta:             'key',
  drafts:           'key, updatedAt',
  secrets:          'key',
  backups:          'id, createdAt',
};
// src/db/versions/v2.ts (ships with spec 011 / v3 release) — first real migration, no row transforms
export const storesV2 = { ...stores, aiNoteCache: 'key, createdAt' };
```

None of the spec-driven field additions change an index, so Dexie stays at v1 until `aiNoteCache`.

| Query | Index |
|---|---|
| Today's meals / reactions / exercise | `localDate` |
| Meals in linking window | `eatenAt` range |
| Meals containing food X | `*foodIds` |
| Reactions linked to meal X | `*mealIds` |
| Reaction group members | `observedAt` equality + filter `entryGroupId` |
| Food search / recents / by status / seeds | `nameKey`, `lastUsedAt`, `tolerance`, `seedKey` |
| Check-in for date | `dailyHealth.localDate` |
| Current stage / history | `startedAt` |
| Unread alerts / for an entry / pending AI | `status`, `[relatedType+relatedId]`, `refinementStatus` |
| Active goals | `status` |

## 5. Cross-entity invariants
1. `Meal.foodIds` = distinct `items[].foodId`.
2. Every `MealItem.foodId` references a Food row (possibly soft-deleted).
3. `Reaction.mealIds` reference meals existing at save with `eatenAt ≤ observedAt + 5 min`; soft-deleted meals are
   ignored by readers, links are not rewritten.
4. Zero live `DietStageEntry` rows until the first stage is set; afterwards exactly one live open entry.
5. One live `DailyHealth` per `localDate`.
6. `Alert.source = 'static'` ⇔ `kind = 'red_flag'`; AI alerts always have `supersedesId` and `aiModel`.
7. `Goal.metAt` present ⇔ `status = 'met'`.
8. `Food.tolerance` changes only through `FoodService.setTolerance` (user action).
9. Derived values (`localDate`, `foodIds`, meal counts, fluid/protein totals, day counters, stage-at-time) are computed,
   never accepted from forms or imports without recomputation.
10. Alerts follow their related entry's soft delete/restore (§3.12); no other cascades exist.

## 6. ER diagram

```mermaid
erDiagram
  PATIENT_PROFILE ||--o{ CARE_TEAM_MEMBER : embeds
  DIET_STAGE_ENTRY }o--|| DIET_STAGE : "stageCode (reference)"
  FOOD ||--o{ MEAL_ITEM : "foodId"
  MEAL ||--|{ MEAL_ITEM : embeds
  MEAL }o--o{ REACTION : "mealIds (0..10)"
  REACTION }o--o| CUSTOM_SYMPTOM : "symptomCode custom:id"
  MEAL_ITEM ||--o{ ALERT : "stage_note (owned)"
  REACTION ||--o{ ALERT : "red_flag (owned)"
  DAILY_HEALTH ||--o{ ALERT : "red_flag (owned)"
  EXERCISE_SESSION ||--o{ ALERT : "red_flag (if 008 OQ-1)"
  ALERT |o--o| ALERT : "supersedesId (ai to rules)"
  GOAL }o--o{ MEAL : "evidenceIds"
  GOAL }o--o{ REACTION : "evidenceIds"
  GOAL }o--o{ EXERCISE_SESSION : "evidenceIds"
  GOAL }o--o{ DAILY_HEALTH : "evidenceIds"
  GOAL }o--o{ DIET_STAGE_ENTRY : "evidenceIds"
  GOAL }o--o| FOOD : "rule.params.foodId"

  PATIENT_PROFILE {
    string id PK "patient-profile"
    string procedureType
    date surgeryDate
    date dischargeDate
    string ostomy
  }
  CARE_TEAM_MEMBER {
    uuid id
    string name
    string role
    string phone
  }
  DIET_STAGE {
    string code PK
    int order
  }
  DIET_STAGE_ENTRY {
    uuid id PK
    string stageCode
    instant startedAt
    instant endedAt
    string direction
  }
  FOOD {
    uuid id PK
    string name
    string nameKey
    string earliestStage
    string tolerance
    number mlPerUnit
    instant hiddenAt
    string seedKey
  }
  MEAL {
    uuid id PK
    instant eatenAt
    date localDate
    string mealType
    uuid_array foodIds
  }
  MEAL_ITEM {
    uuid id
    uuid foodId
    string foodName
    string preparation
    number quantity
    string unit
    int percentEaten
    bool isFluid
    number mlPerUnit
  }
  REACTION {
    uuid id PK
    instant observedAt
    date localDate
    uuid_array mealIds
    bool notFoodRelated
    string symptomCode
    int severity
    int vomitCount
    uuid entryGroupId
  }
  CUSTOM_SYMPTOM {
    uuid id PK
    string name
    string group
  }
  DAILY_HEALTH {
    uuid id PK
    date localDate
    int overall
    int pain
    int sleepQuality
    int bmCount
    int fluidMlOverride
  }
  EXERCISE_SESSION {
    uuid id PK
    instant startedAt
    date localDate
    string activity
    int durationMinutes
    int intensity
    string_array feltTags
  }
  GOAL {
    uuid id PK
    string type
    json rule
    string status
    instant metAt
    instant declinedAt
    string endedBy
    instant archivedAt
  }
  ALERT {
    uuid id PK
    string kind
    string source
    string status
    string relatedType
    string relatedId
    uuid supersedesId
    string aiModel
  }
```

## 7. Export mapping (exportVersion 1)
All tables in §3.1–3.12 are exported in `tables.*` **including soft-deleted rows**. Infrastructure tables (§3.13) are
never exported. Import runs the version upgrade chain, recomputes derived fields (inv. 9), and validates every record
with the current strict Zod schemas. CSV columns per table are defined in spec 007; the full format (envelope,
import pipeline and Combine rules, CSV files and computed columns, versioning procedure) is in
[`EXPORT_FORMAT.md`](EXPORT_FORMAT.md). `backups.label` (DM-007-2) and the `meta` keys `lastExportAt` (last successful
JSON export only) and `lastImportAt` (DM-007-1) are infrastructure and never exported.
