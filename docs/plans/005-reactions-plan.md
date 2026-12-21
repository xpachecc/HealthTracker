# Plan — 005 Reactions (symptoms) with recent-meal suggestions and red-flag care prompts
Spec: docs/specs/005-reactions.md · Branch: feat/005-reactions · Release: v1 · Estimate: 6 sessions · Status: In review
Depends on: plans/specs 001 (scaffold, drafts, Snackbar, Sheet, ScalePicker, DateTimeField, `/more/preferences` slot), 002 (care team, ostomy module), 004 (meals, `MealsRepository.listBetween`, `foodEvidence`, Alerts schema/repository, `AlertService`, alerts inbox, meal timeline/detail, `normalizeName`)

## Approach
Finalize the Reaction / CustomSymptom / Settings schemas (DM-005-1..8, pre-release, no migration) and the symptom
reference list first, then the pure pieces: link state (explicit links only, D18), onset/duration buckets, and the
static red-flag catalogue with thresholds in one constants object and reviewed wording. Repositories and
`CustomSymptomService` / `ReactionService` follow; `logReaction` creates custom symptoms, all group members and any
red-flag Alerts in one transaction, evaluates red flags synchronously (dedup per rule/day, 48 h recency guard) and
emits `reaction.saved` after commit. UI then delivers the reaction form (meal suggestions, "Earlier meal…" picker,
required link choice, symptom chips, severity, location, vomiting count), the non-modal red-flag notice and Today
compact notice, timeline/meal-detail integration, and the `/more/symptoms` and linking-window settings. E2E tap counts,
offline run, golden fixture rows and docs close it. B3 (red-flag wording), A1 and E2 (export shape) are high-risk.

## Progress
| Phase | Tasks | Done |
|---|---|---|
| A — Schemas & symptom reference | 2 | 2 |
| B — Pure domain rules | 3 | 3 |
| C — Repositories & application services | 5 | 5 |
| D — Reaction hooks & UI | 7 | 7 |
| E — Cross-spec checks, E2E, fixtures & docs | 4 | 4 |

## Phase A — Schemas & symptom reference
Goal: reaction-related shapes and codes are final for v1 · Exit criteria: schema unit tests (T7 schema part, T22) green; factories build valid reactions in each link state; symptom codes snapshot-locked.
- [x] 005-A1 — Reaction, CustomSymptom and Settings schema changes (high-risk: export format)
  - Files: `src/domain/schemas/reaction.ts`, `src/domain/schemas/custom-symptom.ts`, `src/domain/schemas/settings.ts`, `src/test/factories/{reaction,custom-symptom}.ts`
  - Do: DATA_MODEL §3.7/3.8 with DM-005-1 (`entryGroupId?`), DM-005-2 (`vomitCount` 1–50 only for `upper_gi.vomiting`), DM-005-4 (`PainLocation` codes), DM-005-5 (`hiddenSymptomCodes: Code[]`, default `[]`), DM-005-6 `.superRefine` (`notFoodRelated ⇔ mealIds.length = 0`, `mealIds` ≤ 10 and distinct, `painLocation` only for `pain_site.*`), DM-005-7 (schema range 60–1440 kept), DM-005-8 (`linkUnsure` absent, `notFoodRelated` required). Severity int 0–10; `observedAt ≤ now + 5 min` via clock-bound schema factory; `symptomGroup` must match the code's group (custom group checked in service).
  - Tests: unit T22 + T7 schema part — rejects `mealIds=[]` with `notFoodRelated=false`, meals with `notFoodRelated=true`, location on non-pain_site, `vomitCount` on non-vomiting, 11 meal ids, duplicate ids.
  - Satisfies: AC7, AC12, AC21, AC22
  - Note: The symptom-group, built-in symptom-code and `PainLocation` code lists the schema validates against were
    placed in `src/domain/reference/symptoms.ts` (where DATA_MODEL §2 locates them) as part of this task, so the
    schema imports reference codes as `meal.ts` does with `preparations.ts`; 005-A2 adds the UI reference
    (`SYMPTOM_GROUPS`, `SYMPTOMS`, `PAIN_LOCATIONS`, `groupOf`, …) and labels to that file.
  - Note: `symptomCode` accepts only the 19 built-in codes or `custom:<lower-case uuid>`; `painLocation` is allowed
    only on built-in `pain_site.*` codes (literal DM-005-6 — a custom `pain_site` symptom has no location, matching
    AC20's three location symptoms). Schema = static `ReactionSchema` + clock-bound `reactionSchemaAt(now)`; issue
    messages are stable codes (`REACTION_ISSUES`). `ReactionObjectSchema` is exported for form `.pick()`.
  - Note: `settings.ts` needed no change — DM-005-5 (`hiddenSymptomCodes: Code[]`, default `[]`) and DM-005-7
    (60–1440) were already in place since 001; tests added for both. Factories: `buildReaction` (linked),
    `buildNotFoodRelatedReaction`, `buildCustomSymptom`.
- [x] 005-A2 — Symptom reference and pain locations
  - Files: `src/domain/reference/symptoms.ts`, `src/features/reactions/strings.ts` (+ test)
  - Do: `SYMPTOM_GROUPS` (4 groups in UI order), `SYMPTOMS` (19 codes incl. `pain_site.bleeding`) with a11y descriptions for Clustering and Sweaty/racing heart, `PAIN_LOCATIONS` (9 incl. `stoma`), `groupOf(code)`, `revealsLocation(code)` (belly, incision, bleeding), `isVomiting(code)`; labels in `strings.ts`.
  - Tests: unit — codes/groups/labels exactly per §Data table (snapshot), `groupOf` for built-in and `custom:` codes.
  - Satisfies: AC11, AC20
  - Note: `groupOf(code, customSymptoms = [])` resolves `custom:<id>` from the passed custom symptoms (`{id, group}`)
    and returns `undefined` for unknown codes; `PAIN_LOCATIONS` marks `stoma` as `ostomyOnly`. Labels, group headings,
    "Yours" and the two a11y descriptions live in `reactionStrings`. The reference lock is an exact-equality test of
    the §Data table in `src/features/reactions/strings.test.ts`; helper tests sit beside the code in
    `src/domain/reference/symptoms.test.ts`.

## Phase B — Pure domain rules
Goal: link semantics, onset/duration and red-flag evaluation are pure and fully tested · Exit criteria: unit tests T6 (unit part), T18, T19, T23–T26, T31, T33 green; banned-word scan passes; type test proves no non-static provider for `red_flag`.
- [x] 005-B1 — Link state, onset and duration buckets
  - Files: `src/domain/reactions/link-state.ts`, `src/domain/reactions/onset.ts` (+ tests)
  - Do: `linkState(r)` → `linked | not_food_related` (B1); `onsetFromMeals(observedAt, meals)` = round minutes from the most recent selected meal (instant math, DST-safe), undefined for not-food-related; relative label "1 h 15 min ago"; duration bucket map Still going → absent, <30 → 15, 30–60 → 45, 1–3 h → 120, 3 h+ → 180, custom 0–10,080; `bucketLabel(minutes)` vs "about N min".
  - Tests: unit T18 (single, multiple, DST fixture, hidden for not-food-related), T19, `linkState` (T6 unit part).
  - Satisfies: AC6, AC18, AC19
  - Note: `onsetFromMeals` returns `undefined` for no meals (not food-related) and for a value outside 0–10,080 min
    (DATA_MODEL §3.7 "omitted if larger"; a meal up to 5 min after `observedAt`, allowed by B5, gives a negative value
    and is treated the same way). Helpers: `formatMinutes` ("1 h 15 min"), `relativeAgoLabel(eatenAt, observedAt)`
    ("… ago", clamped at 0), `DURATION_BUCKETS` (codes `still_going`, `under_30`, `from_30_to_60`, `from_1_to_3_h`,
    `over_3_h` with AC19 labels), `durationMinutesFor`, `durationBucketOf`, `bucketLabel`. The chip labels sit in
    `onset.ts` as the plan places `bucketLabel` there.
- [x] 005-B2 — Reaction red-flag rules (B6)
  - Files: `src/domain/alerts/red-flag-rules.ts`, `src/domain/alerts/red-flag-thresholds.ts` (+ test)
  - Do: `RED_FLAG_THRESHOLDS` (severe pain 8, fever 38.0 °C, vomiting 3 / 24 h, `RED_FLAG_RECENT_HOURS = 48`, no-BM/gas N values for 006); `evaluateReactionRedFlags({saved, recentVomiting, now})` → `RedFlagHit[]` for `redflag.bleeding` (any severity), `redflag.severe_pain` (any `pain_site.*` incl. custom, except bleeding, severity ≥ 8, params `{symptom, severity}`), `redflag.fever` (`systemic.fever`, key `redflag.fever.symptom`), `redflag.vomiting_repeated` (Σ `vomitCount ?? 1` over live vomiting reactions in `(t − 24 h, t]` ≥ 3, params `{count}`); `dedupKey = <ruleId>:<localDate>`; skip when `observedAt < now − 48 h`; hits sorted bleeding → severe pain → fever → vomiting. Shared rule-id/dedup helpers exported for 006.
  - Tests: unit T23 (fever fields), T24 (2 vs 3, 24 h boundary, deleted excluded, default count 1), T25 (7 vs 8, custom pain_site, bleeding excluded from pain rule), T26, T31 (48 h guard), rule order for T32.
  - Satisfies: AC23, AC24, AC25, AC26, AC31, AC32
  - Note: `{symptom}` in `redflag.severe_pain` = the symptom's chip label as shown ("Belly pain", "Incision pain"; held
    as `SEVERE_PAIN_SYMPTOM_NAMES` in `red-flag-rules.ts`, test-locked to `reactionStrings`, like
    `STAGE_MESSAGE_NAMES`) or the custom symptom's name, passed in the optional context field `customSymptoms`
    (domain cannot read feature strings). Casing superseded by the user decision of 2026-10-26 (see 005-B3 Note).
  - Note: one hit per rule per entry; for severe pain the highest-severity qualifying member is used. Vomiting is
    evaluated only when the saved entry has a vomiting member; saved rows replace their stored copies in the 24 h sum
    (edits don't double count). Thresholds also hold `feverF: 100.4` and the two no-BM/gas values for 006. Exported
    for 006: `RED_FLAG_RULE_IDS` (notice order), `redFlagDedupKey`, `isRecentForRedFlags`, `sortRedFlagHits`.
- [x] 005-B3 — Static red-flag wording and provider typing (high-risk: safety copy)
  - Files: `src/domain/alerts/messages.ts`, `src/domain/alerts/red-flag-provider.ts`, `src/domain/alerts/messages.test.ts`, `src/domain/alerts/red-flag-provider.test-d.ts`
  - Do: Add B7 templates `redflag.bleeding`, `redflag.severe_pain`, `redflag.fever.symptom`, `redflag.vomiting_repeated` exactly as written; red-flag Alert builder typed so `kind: 'red_flag'` only accepts `source: 'static'` from `RedFlagRules` (no AI path type-checks); banned-word scan ("emergency", "call 911", "infection", "should", "diagnos", "!").
  - Tests: unit — exact rendered strings; banned-word scan over all red-flag templates; type test (`expectTypeOf`/`@ts-expect-error`) for AI provider on `red_flag`.
  - Satisfies: AC27, AC33
  - Note: Red-flag templates live in `messages.ts` as `renderRedFlagMessage(key, params)` (separate from the stage-note
    `renderAlertMessage`, so the inline "You can still save" suffix can never attach). `red-flag-provider.ts` exports
    `RedFlagProvider` (`id: 'static'` literal), `RedFlagRules` and `redFlagAlertFields(provider, hit)` →
    `RedFlagAlertFields` (`kind: 'red_flag'`, `source: 'static'`, `status: 'unread'`).
  - Note: the `.test-d.ts` file is checked by `npm run typecheck` (tsc includes `src/`; Vitest typecheck mode is not
    configured). It uses a local `Equals` helper plus `@ts-expect-error` instead of `expectTypeOf`, because domain
    files may not import `vitest` (lint rule). A mutation check (widening `id`/`source` to `'static' | 'ai'`) made
    typecheck fail as intended.
  - Note: user decision 2026-10-26 (fix after review): in `redflag.severe_pain`, `{symptom}` is the built-in chip label
    in lower case ("Noted: belly pain at 8/10. Consider mentioning it to your care team.") — `SEVERE_PAIN_SYMPTOM_NAMES`
    now holds the lower-cased labels, test-locked to `reactionStrings.symptom[…].toLowerCase()`; custom symptoms keep
    the user's exact name. Spec 005 B7 updated.

## Phase C — Repositories & application services
Goal: reactions, custom symptoms and red-flag Alerts are written atomically with correct dedup and cascades · Exit criteria: integration/service tests T2, T5, T12–T16 (service parts), T23, T29–T32 (service parts), T34–T36 pass; events fire only after commit; suggestion query < 30 ms on the two-year dataset.
- [x] 005-C1 — Reactions, CustomSymptoms and Alerts dedup repository methods
  - Files: `src/repositories/dexie/reactions-repository.ts`, `src/repositories/dexie/custom-symptoms-repository.ts`, `src/repositories/dexie/alerts-repository.ts`, `src/repositories/types.ts` (+ tests)
  - Do: `ReactionsRepository.listByLocalDate`, `listBetween(from,to)` on `observedAt`, `listByMeal` (`*mealIds`), `listGroup(entryGroupId, observedAt)`; `CustomSymptomsRepository.findByNameKey`; `AlertsRepository.findLiveByDedupKey(key)` (scan live `kind = red_flag`); suggestion query on `meals.listBetween(observedAt − W, observedAt)` sorted desc, and day-paged "earlier" query with no lower bound.
  - Tests: integration T2 (`eatenAt = observedAt − W` included, `observedAt + 1 ms` excluded, drinks included, deleted excluded, DST fixture), earlier-meal paging (T4 repo part), group lookup, dedup lookup; perf < 30 ms.
  - Satisfies: AC2, AC4
  - Note: the suggestion and "earlier" queries are `MealsRepository.listSuggestions(observedAt, W)` (newest first) and
    `listEarlierByDay(before, days)` → `{ days: [{localDate, meals}], nextBefore? }` (strictly `eatenAt < before`, no
    lower bound), so `src/repositories/dexie/meals-repository.ts` changed too. The new repositories are wired into
    `app/services.ts` (`repos.reactions`, `repos.customSymptoms`; `services.test.ts` key list updated) so later
    services and hooks can use them. Tests: `reactions-repository.test.ts`, `meals-repository.suggestions.test.ts`,
    `alerts-repository.test.ts` (dedup), perf `src/test/perf/reaction-suggestions.test.ts` (12 h window < 30 ms).
- [x] 005-C2 — CustomSymptomService and hidden symptom settings
  - Files: `src/application/reactions/custom-symptom-service.ts`, `src/application/settings/settings-service.ts` (hide/unhide helpers) (+ tests)
  - Do: `create(name, group)` with `nameKey = normalizeName` and dedupe against live custom symptoms and built-in label keys (returns the existing code instead of creating); `rename` (name/nameKey only, code unchanged); `deleteIfUnused` (no live or deleted reaction uses it); `hideSymptom/unhideSymptom` updating `settings.hiddenSymptomCodes`.
  - Tests: service T15 (dedupe vs custom & "bloating"), T16 service part (rename keeps code, delete refused when used by a deleted reaction, hide/unhide).
  - Satisfies: AC14, AC15, AC16
  - Note: `create` returns `{kind: 'created' | 'existing_custom', code, customSymptom}` or `{kind: 'built_in', code}`
    (the "existing code" of the plan). Built-in label keys come from `reactionStrings.symptom`, injected by
    `app/services.ts` as `builtInLabels` (application may not import features); `features/reactions/index.ts` now
    exports `reactionStrings` for that. `rename` refuses a name whose key belongs to a built-in or another live custom
    symptom (`DuplicateSymptomNameError`) to keep DATA_MODEL §3.8 uniqueness. `deleteIfUnused` returns
    `'deleted' | 'in_use'` and scans reactions (no `symptomCode` index; ≤ thousands). `hideSymptom`/`unhideSymptom`
    are one-tx read-modify-writes that emit `settings.updated` only when the list changes.
- [x] 005-C3 — ReactionService.logReaction
  - Files: `src/application/reactions/reaction-service.ts`, `src/application/reactions/build-members.ts` (+ tests)
  - Do: One tx over `reactions, customSymptoms, alerts, changes`: create custom symptom if new → build members (shared `observedAt`, `tz`, `mealIds`, `notFoodRelated`, `onsetMinutes`, `durationMinutes`, `notes`; per-member severity, `painLocation` only pain_site, `vomitCount` only vomiting; `entryGroupId` only when ≥ 2) → derive `localDate` → parse each → verify `mealIds` exist with `eatenAt ≤ observedAt + 5 min` (else "That meal is after the symptom time") → load 24 h vomiting window → `evaluateReactionRedFlags` → dedup via `findLiveByDedupKey` (existing live alert → no new alert; `showNotice` if any created or matching existing still unread) → put → commit → emit `reaction.saved` per member.
  - Tests: service T5 (two meals), T6 service part, T12 (shared fields + group id; single has none), T13 (per-symptom severity), T14 (custom symptom same tx, `custom:<id>`), T23 service part, T30 (dedup per rule/day; unread → `showNotice`, read → none), 48 h guard via service, event after commit / none on abort.
  - Satisfies: AC5, AC6, AC7, AC12, AC13, AC14, AC23, AC24, AC25, AC26, AC30, AC31
  - Note: the transaction also lists `meals` (read-only) because the linked meals are checked inside it. Draft shape:
    `ReactionDraft { observedAt, mealIds, notFoodRelated, symptoms: ({code} | {newCustom: {name, group}}) & {severity,
    painLocation?, vomitCount?}[], onsetMinutes?, durationMinutes?, notes? }`; a symptom chosen twice is kept once;
    `onsetMinutes` is dropped for not-food-related (AC18); notes are trimmed. Errors: `ReactionLinkError`
    (`meal_not_found` — missing or deleted meal — / `meal_after_symptom`), `UnknownSymptomError`. Result `redFlags` =
    the alerts the notice shows (created + existing still-unread with the same `dedupKey`), in rule order;
    `showNotice = redFlags.length > 0`. Wired as `services.reactions` (`services.test.ts` key list updated).
- [x] 005-C4 — updateGroup, delete and restore
  - Files: `src/application/reactions/reaction-service.ts` (+ tests)
  - Do: `updateGroup` applies shared fields to all live members, adds members with the same `entryGroupId`, soft-deletes removed members, recomputes `localDate` on `observedAt` change; red flags: newly true → evaluate as new (dedup + recency), no longer true → keep existing Alert; `delete`/`restore` soft-delete/restore members and their Alerts (identical `deletedAt`) in one tx; emit `reaction.saved/deleted/restored`.
  - Tests: service T34 (edit/add/remove member), T35 (newly crossing vs no longer crossing), T36 (delete/undo cascade + change rows).
  - Satisfies: AC34, AC35, AC36
  - Note: user decision 2026-10-26 — when `updateGroup` removes a symptom, that member's Alerts are soft-deleted with
    it (same `deletedAt`; Undo restores both). "Edits never delete a red-flag Alert" applies only to remaining symptoms
    (AC35). Spec 005 AC34/B6 and the Rollback section updated accordingly.
  - Note: `updateGroup(reactionId, draft)`, `delete(reactionId)` and `restore(reactionId)` take any member's id (the
    entry is found via `entryGroupId` + `observedAt`). Kept symptoms are matched by code and keep their row id; a single
    entry that gains a symptom gets a new group id; a group reduced to one symptom keeps its id. Red flags on edit go
    through the same dedup as a new save, so a still-unread alert of a rule that still holds is shown again (AC30).
    `delete` returns the deleted ids (for the Undo snackbar); `restore` brings back only members and alerts carrying the
    deleted row's `deletedAt`. Tests: `reaction-service.update.test.ts` (T34–T36).
  - Note: fix found while building 005-D6 (edit of an entry whose linked meal was deleted): `updateGroup` accepts a
    link the entry already had even if that meal is deleted now (DATA_MODEL §5 inv. 3: links are never rewritten);
    new links still need a live meal (`fix(005-C4)`).
  - Note: review 005 SF-1 (user decision 2026-10-26): red-flag Alert re-homing — on delete, group-edit removal or an
    edit that ends the rule, the day's rule is re-checked over the other live entries (`findRehomeHit`,
    `localDateOfRedFlagKey` in `domain/alerts/red-flag-rules.ts`, generic for 006); a qualifying entry gets the same
    Alert (status kept); Undo skips restoring an Alert whose `dedupKey` is live (`fix(005-review)`).
- [x] 005-C5 — Red-flag read state and unread notice query
  - Files: `src/application/alerts/alert-service.ts` (extend `markRead(ids[])`), `src/repositories/dexie/alerts-repository.ts` (`listUnreadRedFlags()`) (+ tests)
  - Do: Dismiss/Details mark every Alert of the notice read (`status: 'read'`, `readAt`) in one tx; query of live unread `red_flag` alerts for the Today compact notice.
  - Tests: service T29 service part, T32 (single Dismiss marks all read).
  - Satisfies: AC29, AC32
  - Note: `AlertService.markRead(ids: string | string[])` keeps the single-id call of 004 (`AlertDetail`) and its boolean
    result (true when any alert changed); duplicate, read, dismissed and unknown ids are skipped; one change row per
    changed alert, one transaction. `AlertsRepository.listUnreadRedFlags()` = live unread `red_flag` alerts, oldest
    first (status index + kind filter); ordering lines by rule is left to the notice (D5).

## Phase D — Reaction hooks & UI
Goal: the reaction form, red-flag notice, timeline integration and settings screens work end to end · Exit criteria: RTL tests T1, T3, T4, T6, T7, T9, T11, T13, T16, T17, T20, T21, T27, T28, T29, T32, T38, T39 (UI parts) pass, queried by role/label; axe clean on `/log/reaction/new` and the notice.
- [x] 005-D1 — Hooks: meal suggestions and reaction draft
  - Files: `src/features/reactions/hooks/useMealSuggestions.ts`, `src/features/reactions/hooks/useReactionDraft.ts` (+ tests)
  - Do: `useMealSuggestions(observedAt)` reads `settings.reactionWindowMinutes` live and recomputes on `observedAt` or setting change; marks selected meals outside the window; `useReactionDraft` on `useDraft('form:reaction-new' | 'form:reaction-edit:<id>')`.
  - Tests: hook tests — recompute on time change, window setting change applies immediately, draft round-trip.
  - Satisfies: AC2, AC3, AC39
  - Note: `useMealSuggestions(observedAt, selectedMealIds)` → `{ windowMinutes, suggestions, selectedOutside }` (live
    query over settings + `meals.listSuggestions`; selected live meals not in the window come back in
    `selectedOutside`). `ReactionFormState` (in `useReactionDraft.ts`) holds the whole form: `observedAt`, `mealIds`,
    `notFoodRelated`, `symptoms` (code or pending `newCustom`, optional own severity), shared `severity`,
    `perSymptomSeverity`, `painLocation`, `vomitCount`, typed `onsetMinutes`, `duration`, `notes`.
- [x] 005-D2 — ReactionForm shell, link choice and meal suggestion cards
  - Files: `src/features/reactions/components/{ReactionForm,WhenChips,MealSuggestionList,NotFoodRelatedChip}.tsx`, `src/features/reactions/routes.tsx`, `src/features/reactions/index.ts` (route, Quick-add Symptom tile, `exportTables: ['reactions','customSymptoms']`) (+ tests)
  - Do: When chips Now · 30 min ago · 1 h ago · Earlier…; suggestion cards "Lunch · 12:40 PM · 1 h 15 min ago" + item names, none pre-selected, multi-select; "Not food-related" clears selections and vice versa; no "Not sure" anywhere; Save reasons "Choose a symptom" → "Choose a meal or 'Not food-related'"; empty state "No meals logged in the last <W h> hours."; `?meal=<id>` pre-selects even outside the window; snackbar "Symptom saved." unless a notice shows.
  - Tests: RTL T1, T3 (retained out-of-window selection labeled), T6 (mutual exclusion; no "Not sure" in DOM), T7 (reason), T9, `?meal=` preselect.
  - Satisfies: AC1, AC2, AC3, AC6, AC7, AC8, AC9, AC10
  - Note: post-save landing = Today (plan 000 spec-gap default): the form navigates to `/today` (replace) with
    `state.reactionSaved` unless `showNotice`; "Symptom saved." is rendered on Today by `SymptomSavedSnackbar`, a
    `today-cards` contribution (extra file; `contributions.ts` holds the tile, Today contribution and export tables;
    `app/modules.ts` registers them and `app/strings.ts` adds the "Symptom" tile label; `QuickAddSheet.test.tsx` now
    expects Meal, Drink, Symptom). `WhenChips` wraps the shared `DateTimeField` (same chips). Form logic is pure in
    `reaction-form-state.ts` (`saveBlock`, toggles, onset, `toReactionDraft`); `ReactionDraftOffer` and
    `NewReactionScreen` are small extra files. `ReactionForm` takes `renderSymptoms` / `onEarlierMeal` hooks that
    005-D4 / 005-D3 fill; until then RTL tests restore a draft holding a symptom and severity. A
    `meal_after_symptom` rejection shows "That meal is after the symptom time" inline (B5).
- [x] 005-D3 — "Earlier meal…" picker and "+ Log that meal" round trip
  - Files: `src/features/reactions/components/EarlierMealSheet.tsx`, `src/features/meals/index.ts` (public "open meal form and return selected id" entry) (+ tests)
  - Do: Sheet listing live meals older than the window grouped by local day, newest first, native date jump, no age cap, multi-select (added as "outside the usual window"); "+ Log that meal" opens the meal form with the reaction draft kept, and returns with the new meal selected.
  - Tests: RTL T4 (grouping, date jump, multi-select, round trip keeps draft).
  - Satisfies: AC4
  - Note: hand-off via router state (plan Risks): `openMealFormReturning(navigate, returnTo)` opens `/log/meal/new`
    with `{returnTo}`; after Save `MealForm` replaces itself with `returnTo` + `{loggedMealId}` (in-app `/log/` paths
    only; ids only). Public in `features/meals/index.ts` (`meal-form-return.ts`, plus `loggedMealIdOf`). Before
    leaving, the reaction form writes its draft; `NewReactionScreen` restores it without the Continue offer and adds
    the new meal. The sheet pages 7 local days at a time ("Show earlier days") on `listEarlierByDay`; the date jump
    starts the list at the end of the chosen local day; "Add (n)" adds the picked meals. Helpers in
    `earlier-meals.ts`. `ReactionForm` owns the sheet (the `onEarlierMeal` prop of D2 became `returnPath`).
- [x] 005-D4 — Symptom chips, custom symptom, severity, location, vomiting count, onset, duration
  - Files: `src/features/reactions/components/{SymptomChips,AddSymptomSheet,SeverityPickers,PainLocationChips,VomitCountStepper,OnsetField,DurationChips}.tsx` (+ tests)
  - Do: Grouped chips (4 groups + "Yours", hidden codes excluded), "+ Add symptom" (name + group; duplicate selects existing); one ScalePicker (unset, anchors "0 = Barely there · 10 = Worst", value announced with its word) or "Set severity for each"; "Where?" auto for belly/incision/bleeding (Stoma only with ostomy module, single select); "How many times?" stepper default 1 (1–50) for Vomiting; onset "About 1 h 15 min after Lunch" (editable minutes 0–10,080, hidden for Not food-related); duration chips.
  - Tests: RTL T11, T13, T17 (a11y), T20 (stoma only with module), T21, onset display/hide, add-symptom dedupe selects existing.
  - Satisfies: AC11, AC12, AC13, AC14, AC15, AC17, AC18, AC19, AC20, AC21
  - Note: extra files `SymptomSection.tsx` (composes the D4 parts; `ReactionForm` renders it — the D2
    `renderSymptoms` seam is gone) and `symptom-options.ts` (chip groups, typed-name resolution, labels). "+ Add
    symptom" writes nothing: a typed name matching a built-in label or live custom symptom (normalized key) selects
    it, otherwise a pending `newCustom` chip appears under "Yours" and the service creates it on Save (AC14). "Set
    severity for each" appears with ≥ 2 symptoms; Save keeps "Choose a symptom" until every symptom has a severity
    (AC1 wording). Selected hidden symptoms stay visible; Where? is a single-select radiogroup (tap again clears);
    "How long?" sits under "More details" (UX §6.5) with Custom minutes 0–10,080. Onset "Change" shows a minutes
    field; an empty field falls back to the computed onset.
- [x] 005-D5 — Red-flag inline notice, Today compact notice, red-flag alert detail
  - Files: `src/features/alerts/components/{RedFlagNotice,TodayCareNotice}.tsx`, `src/features/alerts/components/AlertDetail.tsx` (care variant), `src/features/alerts/index.ts` (`todayContributions`, `showRedFlagNotice` API) (+ tests)
  - Do: Compact Care AlertCard at the top of the landing screen: one B7 line per rule in rule order, `meta` "Saved to Notes & prompts.", "Details" link to `/alerts/:alertId`, ✕ "Dismiss note"; `role="status"`, `aria-live="polite"`, no focus move, no scrim, no auto-dismiss, no `tel:`/call button; stays at the top of Today until read; reshown for an existing unread Alert; alert detail shows stored message and care-team contacts as selectable text, or the empty-care-team text link to More → Care team.
  - Tests: RTL T27 (non-modal assertions, DOM has no `tel:`), T28, T29 UI part, T32 UI part (one notice, ordered lines, single Dismiss).
  - Satisfies: AC27, AC28, AC29, AC30, AC32
  - Note: the reaction form always lands on Today (plan 000 default), so the post-save notice IS the Today notice:
    `TodayCareNotice` (an `alertTodayContributions` card, order 0, registered on the core module) shows
    `RedFlagNotice` for every live unread red flag. No separate imperative `showRedFlagNotice` call is needed; the
    public API is the exported `RedFlagNotice` / `TodayCareNotice` components. Dismiss and Details call
    `AlertService.markRead(ids)` for every alert in the notice. Lines sort by rule order, then age. `ui/AlertCard`
    gained the `care` variant (♡, `--care-*` tokens, outline + left rule). The alert detail for a red flag shows the
    care variant, the source and `CareContacts` (plain text from the profile; empty state links to
    `/more/care-team`). Extra files: `CareContacts.tsx`, `features/alerts/contributions.ts`.
- [x] 005-D6 — Timeline rows, reaction edit, meal-card integration
  - Files: `src/features/reactions/components/{ReactionTimelineRow,ReactionDetail}.tsx`, `src/features/reactions/index.ts` (`todayContributions`), `src/features/meals/components/{MealTimelineRow,MealDetail}.tsx` (menu item / section via meals' public slot) (+ tests)
  - Do: Row copy "Bloating · 4/10 · after Lunch" / "· not food-related" / group "Bloating, Gas · 4/10"; `/log/reaction/:reactionId` opens the whole group in the form; ⋯ Delete with Undo snackbar "Symptom deleted."; meal ⋯ "Log symptom after this" → `?meal=<id>`; meal detail "Symptoms logged after this meal" list and button; reaction detail shows "Meal deleted" for a deleted linked meal.
  - Tests: RTL T38, group edit open, delete + Undo, "Meal deleted" label (T37 UI part).
  - Satisfies: AC8, AC34, AC36, AC37, AC38
  - Note: "meals' public slot" = two new registry contribution types in `application/modules/types.ts`:
    `mealMenuItems` (label + `path(mealId)`, rendered in `MealTimelineRow`'s ⋯ menu) and `mealDetailSections`
    (component with `{mealId}`, rendered at the end of `MealDetail`); the `reactions` module contributes "Log symptom
    after this" and `MealSymptomsSection`. Today rows come from `ReactionsTimeline` (`today-timeline`, order 20;
    entries grouped by `entryGroupId`; renders nothing when empty). Row copy: symptoms in reference order, the entry's
    highest severity, linked live meals newest first ("after Lunch, Drink"), "Meal deleted" when every linked meal
    is deleted. `/log/reaction/:reactionId` = `EditReactionScreen` (`ReactionForm` in edit mode: "Edit symptom",
    "Save changes", `updateGroup`; `formFromEntry` rebuilds the state — one severity when all members share it, else
    "Set severity for each"); `ReactionDetail` lists deleted linked meals as "Meal deleted" on the edit screen. Extra
    files: `EditReactionScreen`, `ReactionsTimeline`, `MealSymptomsSection`, `MealLinkSection` (split out of
    `ReactionForm`), `reaction-entry.ts`. Needed the `fix(005-C4)` above for edits of entries with deleted meals.
- [x] 005-D7 — `/more/symptoms` manager and linking window preference
  - Files: `src/features/settings/components/{SymptomsManager,LinkingWindowSetting}.tsx`, `src/features/settings/index.ts` (`moreRows`, preferences slot) (+ tests)
  - Do: Rename custom, hide/unhide built-in and custom, delete custom only if unused (else offer hide); past reactions with hidden symptoms still show labels; "Linking symptoms to meals" 4 h · 6 h · 8 h · 12 h → `settings.reactionWindowMinutes` (240/360/480/720), default 6 h, via `SettingsService.update` (`settings.updated`), never touching stored `mealIds`.
  - Tests: RTL T16 UI part, T39 UI part (options, default, applies to suggestions).
  - Satisfies: AC16, AC39
  - Note: `/more/symptoms` and its More row ("Your symptoms list", order 50, UX §6.12) are exported from
    `features/settings/contributions.ts` and registered on the `reactions` module (`app/modules.ts`); the Preferences
    meta line now reads "Units, theme, linking window" (`MoreScreen.test.tsx` updated; its stub reactions row was
    dropped because the real module now contributes it). The manager lists every built-in symptom by group and
    "Yours" (custom, by name) with Hide/Show; custom rows add Rename (a taken name shows "Another symptom already has
    this name.") and Delete behind a confirm sheet (custom symptoms have no restore, so confirm instead of Undo); a
    used symptom stays with "…You can hide it instead." No "add" on this screen (not in the plan; symptoms are added
    while logging). `LinkingWindowSetting` replaces the Preferences placeholder slot (SegmentedControl "Look back").
  - Note: a flaky C5 test (same `createdAt` under the fixed clock) was made order-independent in a separate
    `test(005-C5)` commit.

## Phase E — Cross-spec checks, E2E, fixtures & docs
Goal: evidence/correlation consistency, end-to-end proof and documentation · Exit criteria: T37, T39 service parts green; E2E T8, T10, T41 pass at 390×844 incl. offline with network guard; golden fixture round-trips; docs merged.
- [x] 005-E1 — Evidence consistency tests (deleted meals, window changes)
  - Files: `src/domain/correlation/exposures.test.ts` (extend), `src/application/reactions/window-setting.test.ts`
  - Do: Prove `foodEvidence` ignores a deleted linked meal while the reaction keeps `mealIds`; changing `reactionWindowMinutes` changes suggestions only, never stored `mealIds` or evidence counts (explicit links only, D18).
  - Tests: unit/service T37, T39 service part.
  - Satisfies: AC37, AC39
  - Note: `exposures.test.ts` gained T37 cases built from real `Reaction` factory rows (contract with
    `EvidenceReaction`); `window-setting.test.ts` runs through the services (log meals and a reaction, change
    `reactionWindowMinutes` 360 → 480 → 240, delete a linked meal) and checks suggestions change while stored
    `mealIds` and `foodEvidence` do not.
- [x] 005-E2 — Golden v1 export fixture rows for 005 (high-risk: export format)
  - Files: `src/test/fixtures/export/v1.json`, `src/application/transfer/golden-v1-005.test.ts`
  - Do: Add a grouped pair (`entryGroupId`), a custom symptom, each link state (linked, not food-related), a vomiting reaction with `vomitCount`, a red-flag Alert, `settings.hiddenSymptomCodes`; parse with current schemas and re-serialize deep-equal.
  - Tests: export T40.
  - Satisfies: Export impact (spec §Data)
  - Note: rows added to `v1.json` (pre-release, exportVersion 1, as the plan states): custom symptom "Gurgling", a
    Bloating + Gas pair (`entryGroupId`, linked to the golden meal), a linked custom-symptom reaction, a not-food-related
    vomiting reaction (`vomitCount: 3`), its `redflag.vomiting_repeated` Alert, and `hiddenSymptomCodes:
    ['lower_gi.urgency']`. Existing rows unchanged. `golden-v1-004.test.ts` now checks only the stage-note alerts
    (its "both rule kinds" case had assumed every alert is a stage note).
  - Note: review 005 SF-2 (`fix(005-review)`): golden files are kept forever, so `v1.json` and
    `golden-v1-004.test.ts` are back to their main-branch content and the 005 rows live in a new cumulative
    `src/test/fixtures/export/v1-005.json` (the 004 file plus the 005 rows), checked by `golden-v1-005.test.ts`
    (round-trip, the 004 rows unchanged, the 005 rows).
- [x] 005-E3 — E2E: tap counts, red-flag notice, offline
  - Files: `test/e2e/reaction-log.spec.ts`, `test/e2e/reaction-offline.spec.ts`
  - Do: T8 meal ⋯ → Log symptom → symptom → severity → Save = 5 taps with meal preselected; T10 Add → Symptom → meal → chip → severity → Save = 6 taps + snackbar; T41 offline Bleeding entry shows the non-modal notice, no network requests (guard), other controls still operable.
  - Tests: E2E (Playwright `mobile-390`, Chromium + WebKit).
  - Satisfies: AC8, AC10, AC27
  - Note: run on the Chromium projects `mobile-390` and `mobile-360` only — WebKit is not available in this
    environment (user-approved); the WebKit projects remain for CI. T8 = 5 taps and T10 = 6 taps measured with the
    trusted-click counter; T41 runs offline after the service worker took control, with the network guard on; an extra
    case checks Save stays disabled until a link choice and that no "Not sure" text exists. Full Chromium suite: 138
    passed.
- [x] 005-E4 — Documentation
  - Files: `docs/USER_GUIDE.md`, `docs/platform/DATA_MODEL.md`, `docs/platform/SCHEMA_HISTORY.md`, `docs/ux/000-app-ui.md`, `docs/ROADMAP.md`, `docs/specs/005-reactions.md` (AC checkboxes)
  - Do: User guide "Log a symptom", "Care notes", "Your symptoms list", "Linking window"; record DM-005-1..8 in Dexie v1 / exportVersion 1 (note `painLocation` also covers bleeding location per architect ruling); UX deltas (Where? for Bleeding, PainLocation list, no Not sure, Earlier meal picker, inline notice).
  - Tests: `npm run lint:copy`.
  - Satisfies: Definition of Done (docs)
  - Note: USER_GUIDE gained "Log a symptom", "Care notes", "Your symptoms list" and the linking-window line under
    Preferences; DATA_MODEL §3.7 and SCHEMA_HISTORY record DM-005-1..8 in Dexie v1 / exportVersion 1 (painLocation also
    covers bleeding); UX §6.5 wireframe and deltas updated (§6.6 and D-15 already matched); ROADMAP 005 → In review;
    all 39 spec ACs checked. `npm run lint:copy` passes.

## AC coverage
| AC | Task(s) |
|---|---|
| AC1 | 005-D2 |
| AC2 | 005-C1, 005-D1, 005-D2 |
| AC3 | 005-D1, 005-D2 |
| AC4 | 005-C1, 005-D3 |
| AC5 | 005-C3 |
| AC6 | 005-B1, 005-C3, 005-D2 |
| AC7 | 005-A1, 005-C3, 005-D2 |
| AC8 | 005-D2, 005-D6, 005-E3 |
| AC9 | 005-D2 |
| AC10 | 005-D2, 005-E3 |
| AC11 | 005-A2, 005-D4 |
| AC12 | 005-A1, 005-C3, 005-D4 |
| AC13 | 005-C3, 005-D4 |
| AC14 | 005-C2, 005-C3, 005-D4 |
| AC15 | 005-C2, 005-D4 |
| AC16 | 005-C2, 005-D7 |
| AC17 | 005-D4 |
| AC18 | 005-B1, 005-D4 |
| AC19 | 005-B1, 005-D4 |
| AC20 | 005-A2, 005-D4 |
| AC21 | 005-A1, 005-D4 |
| AC22 | 005-A1 |
| AC23 | 005-B2, 005-C3 |
| AC24 | 005-B2, 005-C3 |
| AC25 | 005-B2, 005-C3 |
| AC26 | 005-B2, 005-C3 |
| AC27 | 005-B3, 005-D5, 005-E3 |
| AC28 | 005-D5 |
| AC29 | 005-C5, 005-D5 |
| AC30 | 005-C3, 005-D5 |
| AC31 | 005-B2, 005-C3 |
| AC32 | 005-B2, 005-C5, 005-D5 |
| AC33 | 005-B3 |
| AC34 | 005-C4, 005-D6 |
| AC35 | 005-C4 |
| AC36 | 005-C4, 005-D6 |
| AC37 | 005-D6, 005-E1 |
| AC38 | 005-D6 |
| AC39 | 005-D1, 005-D7, 005-E1 |
| Export impact | 005-E2 |

## Risks & mitigations
- **High-risk: safety wording and red-flag logic (B2, B3).** Thresholds live only in `RED_FLAG_THRESHOLDS`; wording only
  in `messages.ts` with exact-string and banned-word tests; type test forbids non-static providers. Review copy with
  the user before merge.
- **High-risk: export shape (A1, E2).** DM-005 changes must land before Dexie v1 / `exportVersion 1` ships; otherwise
  add a Dexie upgrade + importer step. Golden fixture test guards it.
- **Open questions implemented as proposed, pending confirmation:** Q-005-1 (one alert per rule/day, reshow only while
  unread), Q-005-2 (48 h recency guard), Q-005-7 (leakage folded into `lower_gi.lars_clustering`). Q-005-5 (exercise
  pain) belongs to spec 008 — the catalogue exposes the rule helper but this plan adds no exercise trigger.
- **Spec gap — "screen the user lands on":** AC27 doesn't define where the form returns after save. Plan: return to
  the previous screen (Today by default) and render the notice there via the alerts feature's public API; confirm
  with UX.
- **Spec gap — "+ Log that meal" return mechanism (AC4):** spec defines the behaviour but not the hand-off. Plan uses
  router navigation state (UUIDs only, never names), keeping the reaction draft in `drafts`; requires a small public
  entry in `features/meals/index.ts` owned by 004.
- **Spec gap — Journal rows:** AC38 mentions the Journal timeline, but no spec owns Journal day lists/search; only the
  reaction row contribution is built here.
- **Dependency on 004 shared pieces** (Alert schema refinement, `AlertService`, alerts inbox, meal timeline/detail
  slots). If 004 shapes differ, adapt via 004's `index.ts` rather than importing internals (lint enforces).

## Rollback / data safety
- Schema changes are additive and pre-release; no Dexie migration runs, so reverting the branch is safe. Rows written
  before a revert remain valid and exportable (007).
- All writes go through the base repository with change log and soft delete; reaction delete is undoable and cascades
  only to its own Alerts. Edits never delete the red-flag Alert of a symptom that stays in the entry, even when the rule
  no longer holds (record of what was shown, AC35); a symptom removed by a group edit is soft-deleted together with its
  Alerts (same `deletedAt`; Undo restores both) — user decision 2026-10-26.
- Half-entered reactions survive interruptions and the "+ Log that meal" detour via `form:reaction-new` drafts.

## Verification
- `npm run lint && npm run lint:copy && npm run typecheck && npm test && npm run build && npm run test:e2e`
- Perf smoke: suggestion query < 30 ms on the two-year dataset (`npm test -- src/test/perf`).
- Manual on a phone (installed PWA, airplane mode): log a symptom from a meal card in 5 taps and from Add in 6 taps;
  confirm Save is disabled until a meal or "Not food-related" is chosen; group Bloating + Gas; add a custom symptom;
  log Bleeding and Vomiting ×3 and see the calm inline notice (no scrim, no call button, rest of the screen usable),
  dismiss it, check the Today compact notice and alert detail with care-team contacts; delete with Undo; change the
  linking window; screen reader announces severity words and the notice politely.

## Done checklist
- [x] All 39 acceptance criteria in docs/specs/005-reactions.md are met and checked off.
- [x] Tests per `testing.md` pass (domain unit, repository integration, service with fixed Clock, RTL, E2E at 390×844 incl. offline, golden fixture); `npm run lint` and `npm run typecheck` clean.
  - Note: 1446 unit/integration tests, `lint`, `lint:copy`, `typecheck` and `build` clean; E2E 138/138 on the Chromium
    projects `mobile-390` / `mobile-360` (incl. offline and axe). WebKit projects not run — WebKit is unavailable in
    this environment (user-approved); run them in CI.
- [ ] `code-reviewer` run with no open blocking findings.
  - Note: left for the review stage (005-R).
- [ ] `regression-impact-analyzer` run (touches schemas, `domain/alerts`, shared `ui/`).
  - Note: left for the review stage (005-R); shared changes to flag: `ui/AlertCard` (care variant),
    `application/modules/types.ts` (`mealMenuItems`, `mealDetailSections`), `MealForm` return path, `MealsRepository`
    suggestion queries, `AlertService.markRead(ids)`, golden `v1.json` rows.
- [x] Docs updated: `docs/USER_GUIDE.md` (symptoms, care notes, settings), `docs/platform/` (DATA_MODEL, SCHEMA_HISTORY), UX deltas.
- [x] `docs/ROADMAP.md` status updated.
  - Note: 005 → In review (Done after review).
