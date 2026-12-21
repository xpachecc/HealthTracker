# Data Model Rules

Full field-level definitions (types, validation, indexes, ER diagram): `docs/platform/DATA_MODEL.md` — it wins on detail.
Conventions: ADR-0003 (sync-ready), ADR-0007 (meal aggregate), ADR-0008 (time), ADR-0013 (reference content).

## Common fields (every user-data entity)
`id` (UUID v4), `createdAt`, `updatedAt` (ISO UTC, ms), `tz` (IANA zone at entry), `deletedAt?`, `schemaVersion`.
- Timed entities (Meal, Reaction, ExerciseSession) also store a derived `localDate` (`YYYY-MM-DD`) — the canonical day.
- No placeholder values for required choices: never store "unknown" / "not sure" for a required classification
  (e.g. reaction ↔ meal link); require a real answer before save. Optional fields stay absent instead.
- Singletons use fixed ids: PatientProfile `"patient-profile"`, Settings `"settings"`.
- Every write goes through the base repository, which stamps `updatedAt` and appends a `changes` row in the same tx.
- Soft delete only (`deletedAt`); tombstones are kept and exported. The only cascade: Alerts follow their related
  entry's soft delete/restore (same `deletedAt`, same tx). Other references are never rewritten — readers filter.
- Derived values (`localDate`, `Meal.foodIds`, meal counts, fluid/protein totals) are computed by domain code,
  never taken from forms or imports.

## Core entities (evolve via specs + ADRs)
- **PatientProfile** (singleton; clinical fields optional because setup steps are skippable): `procedureType?`,
  `procedureOther?`, `surgeryDate?`, `dischargeDate?` (LocalDate), `ostomy?` (none|colostomy|ileostomy) + `ostomyTemporary?` + `plannedReversalDate?`, `allergies[]`, `intolerances[]`,
  `preferences[]`, `careTeam: {id, name, role, phone}[]`, `onboardingCompletedAt?`
- **Settings** (singleton): display `units`, `theme`, `dayCounters`, `reactionWindowMinutes` (default 360; UI
  240/360/480/720), `hiddenSymptomCodes[]`, `modules` overrides, `ai` ({enabled, consentAcceptedAt?, consentVersion?,
  sendConstraints, modelOverride?}; `ai.enabled` is the single switch for the ai-notes module), `firstDayOfWeek`.
  The API key is never here (see `secrets`).
- **DietStage** (reference data in code, `domain/reference/diet-stages.ts`, not a table): `code`
  (npo|clear_liquid|full_liquid|pureed|soft|low_residue|regular), `order`, name/description/keyFoods/purpose keys.
- **DietStageEntry** (history): `stageCode`, `startedAt`, `endedAt?`, `direction` (start|advance|regress|change,
  always derived), `notes?`. Zero entries until the first stage is set; then exactly one open entry (no `endedAt`);
  any stage may follow any stage. Meals don't store a stage — it is derived with `stageAt(eatenAt)`.
- **Food** (catalog): `name`, `nameKey` (normalized), `brand?`, `category?`, `tags[]`, `defaultUnit`,
  `defaultQuantity?`, `defaultPreparation?`, `isFluidDefault`, `mlPerUnit?` (non-volume default units), `earliestStage?`, `proteinGPerUnit?`, `fiberGPerUnit?`,
  `tolerance` (tolerated|caution|avoid|not_tried — user-set only) + `toleranceUpdatedAt?`, `isFavorite`,
  `hiddenAt?`, `lastUsedAt?`, `useCount`, `seedKey?` (seed rows; seed rows use fixed UUIDs). Category and tags come
  from the reference vocabularies in `domain/reference/`.
- **Meal** (aggregate root): `eatenAt`, `localDate`, `mealType` (breakfast|lunch|dinner|snack|drink),
  `items: MealItem[]` (embedded), `foodIds[]` (derived, multiEntry index), `notes?`
- **MealItem** (embedded): `id`, `foodId` (required — every item links a Food, auto-created if new), `foodName` +
  `brand?` (snapshots), `preparation` (as_is|raw|boiled|steamed|baked|fried|grilled|pureed|other) + `preparationOther?`,
  `quantity`, `unit` (cup|tbsp|tsp|oz|fl_oz|g|ml|piece|serving|bites|sips), `percentEaten?` (0–100), `proteinG?`,
  `fiberG?`, `isFluid`, `mlPerUnit?` (snapshot from Food).
- **Reaction**: `observedAt`, `localDate`, `mealIds: string[]` (0–10, user-picked from meals in the linking window),
  `notFoodRelated: boolean` (⇔ `mealIds` empty; otherwise 1–10 meals — no "not sure" state), `symptomCode` (built-in `group.code` or `custom:<id>`; includes `pain_site.bleeding`,
  confirmed), `symptomGroup` (upper_gi|lower_gi|pain_site|systemic), `severity` 0–10,
  `painLocation?` (pain_site only), `vomitCount?` (vomiting only), `entryGroupId?` (symptoms saved together),
  `onsetMinutes?`, `durationMinutes?`, `notes?`. Link states: linked / not food-related (never counts as
  food evidence). Only explicit links count — no timing-only attribution (ADR-0009 rev 3).
- **CustomSymptom**: `name`, `nameKey`, `group`.
- **DailyHealth**: one live row per `localDate` — `overall`, `energy`, `pain`, `mood`, `appetite` (0–10),
  `sleepHours`, `sleepQuality` (1–4), `bmCount?`, `bristolType?`, `gasPassed?`, `ostomyOutput?` (if enabled),
  `weight?`, `temperature?` (value + unit), `fluidMlOverride?`, `notes?`. All measures optional (≥ 1 present).
  Daily fluid total = `fluidMlOverride ?? computed sum of fluid items` (the auto-sum is not stored).
- **ExerciseSession**: `startedAt`, `localDate`, `activity` (walk|pt|stretching|stairs|breathing|custom) +
  `customActivity?`, `durationMinutes`, `intensity` (1–5), `steps?`, `distance?` + unit, `painDuring?`, `painAfter?`
  (0–10), `feltTags?` (good|tired|sore|short_of_breath), `feltNotes?`, `source` (`manual`; future imports), `externalId?`
- **Goal**: `title`, `type` (habit_target|symptom_free_streak|food_reintroduction|milestone — UX category),
  `rule: GoalRule` (kind days_meeting|every_day|streak|count|reach + `metricId` + `params` + comparator/target/window),
  `startDate`, `endDate?`, `status` (active|pending_confirmation|met|missed|paused), `statusChangedAt`, `metAt?`
  (set only after user confirms), `evidenceIds[]` (captured at confirmation), `declinedAt?`, `evidenceReviewedAt?`,
  `endedBy?` (window|user), `archivedAt?`, `lastEvaluatedAt?`, `lastProgress?`. Semantics (spec 009, grill D17):
  streaks count logged days only; reintroduction = N clean eatings **in a row** (qualifying reaction resets to 0);
  stage milestone met at stage X or any later stage (`DietStage.order`, `gte`).
- **Alert**: `kind` (stage_note|red_flag), `source` (rules|ai|static; red_flag ⇒ static), `status`
  (unread|read|dismissed), `readAt?`, `message` (rendered snapshot), `messageKey?` + `messageParams?`, `relatedType`
  (meal_item|meal|reaction|daily_health|day|exercise_session), `relatedId`, `relatedParentId?`, `stageCode?`
  (snapshot, never re-evaluated), `ruleId?`, `dedupKey`, `supersedesId?` (AI → rule alert), `aiModel?`,
  `refinementStatus?`, `refinementAttempts?`
- **Infrastructure tables** (never exported): `changes` (change log), `meta`, `drafts` (one per form key, no age
  purge), `secrets`, `backups`, and `aiNoteCache` (Dexie v2, spec 011).

## Goals must be evaluable
Every goal references a `metricId` registered in `src/domain/metrics/registry.ts` — a pure function computing the
value from logged data (kinds daily|point|period; missing-data policy zero|unknown|zero_if_observed) — and a `GoalRule` evaluated by `src/domain/goals/evaluate.ts` (ADR-0004), e.g.
"walk ≥ 20 min on 5 of 7 days", "no reaction ≥ 5 severity for 14 days". Free-text-only goals are not allowed.
Metric ids and reference codes are persistent contracts: renaming/removing one requires a migration.

## Indexes
Index only fields that are queried (see DATA_MODEL §4). Booleans and `undefined` can't be indexed in IndexedDB — use
enum fields (e.g. `Alert.status`) instead. Adding a non-indexed field needs no Dexie version bump; adding/changing an
index does.

## Migrations
- Every Dexie version bump (`src/db/versions/vN.ts`) has an upgrade function and a test that loads a fixture of the
  previous version (`src/test/fixtures/db/`), plus a full-chain test.
- A JSON snapshot is written to `backups` before any upgrade runs; a failed upgrade must leave the old DB intact.
- Never drop a field with user data without migrating it. Record each version in `docs/platform/SCHEMA_HISTORY.md`.
- Export format carries `exportVersion`; import handles every prior version via a pure upgrade chain (ADR-0006).
