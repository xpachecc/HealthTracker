# Regression impact — 005 Reactions

Date: 2026-10-26 · Analyzer: `regression-impact-analyzer` skill · Scope: `git diff --name-only main...HEAD`
(128 files) · Companion review: [005-reactions-review.md](005-reactions-review.md)

## Change summary
Spec 005 adds:
- **Schemas:** the final `Reaction` and `CustomSymptom` schemas (DM-005-1..8).
- **Symptom reference:** codes, groups, pain locations.
- **Pure domain:** link state, onset and duration buckets, and **red-flag rules** with `RED_FLAG_THRESHOLDS`, static
  wording, and a static-only provider type.
- **Repositories:** reactions (`listByLocalDate`, `listBetween`, `listByMeal`, `listGroup`) and custom symptoms.
- **Services:** `ReactionService` (log; group update, delete and restore with the alert cascade) and
  `CustomSymptomService`.
- **UI:** the reaction form and Earlier meal picker, the symptoms manager, the linking-window preference, the Today
  red-flag care notice and alert detail contacts, and Today rows.

It changes shared code from 001–004:

| Shared surface | Change in 005 |
|---|---|
| `application/modules/types.ts` | New `MealMenuContribution` (`label`, `path(mealId)`) and `MealDetailContribution` (component receiving `{ mealId }`); `ModuleDefinition.mealMenuItems` / `mealDetailSections` |
| `app/modules.ts` | `reactions` contributes routes, Quick-add tile, Today contributions, the meal menu item and meal detail section, `exportTables`; `core` gets the care notice (`today-cards`, order 0) |
| `features/meals` (MealDetail, MealTimelineRow, MealForm, `meal-form-return.ts`) | Render the contributed sections and menu items; return-path support for "log that meal" from the reaction form |
| `application/alerts/alert-service.ts` | `markRead(ids: string \| string[])` (one transaction) |
| `repositories/dexie/alerts-repository.ts` | `listUnreadRedFlags`, `findLiveByDedupKey` (scan of the `kind` index) |
| `repositories/dexie/meals-repository.ts` | `listSuggestions(observedAt, windowMinutes)`, `listEarlierByDay(before, days)` |
| `application/services/settings-service.ts` | `hideSymptom` / `unhideSymptom` (read-modify-write inside the transaction) |
| `domain/alerts/messages.ts` | `renderRedFlagMessage` (B7 templates) |
| `src/test/fixtures/export/v1.json` | Golden file edited in place: reactions, custom symptoms, a red flag, changed `hiddenSymptomCodes` (review SF-2) |

There is no Dexie bump. `exportVersion` stays 1.

## Impact map
| Changed | Dependents | Feature | Risk | Failure mode | Covered by test? |
|---|---|---|---|---|---|
| `domain/alerts/red-flag-rules.ts` (`RED_FLAG_RULE_IDS`, `redFlagDedupKey`, `isRecentForRedFlags`, `sortRedFlagHits`, `RedFlagHit`) + `red-flag-thresholds.ts` + `red-flag-provider.ts` | **006** check-in rules (`redflag.severe_pain` from `DailyHealth.pain`, `redflag.fever` from temperature, `redflag.no_bm_gas`), which must reuse these helpers and dedup keys; 007 import (recency guard: imports never prompt) | daily-health, alerts | **High** | 006 must extend `RedFlagProvider` with check-in evaluation, keeping `id: 'static'` and the `test-d` guard. It must use `localDate ≥ today − 2` recency for check-ins, and the shared `<ruleId>:<localDate>` key, so a fever symptom and a high temperature on the same day give one alert. Also: `feverF` is compared in °F, and a stored temperature must be compared in its own unit. The `RedFlagMessageKey` union must gain `redflag.fever.temperature` and `redflag.no_bm_gas`. Exhaustive `RED_FLAG_TEMPLATES` forces wording for each. | `red-flag-rules.test.ts`, `messages.test.ts`, `red-flag-provider.test-d.ts` |
| Alert lifecycle (dedup + delete cascade) | 006 check-in delete and edit; 007 merge | alerts | **High** | Deleting the triggering entry drops the day's alert even when another trigger (reaction or check-in) remains (review SF-1, reproduced). Undo can create a duplicate `dedupKey` (nit). 006 must decide the same "rule no longer holds" behavior for check-in edits (005 keeps the alert for a kept symptom). | Cascade tests; no "second trigger survives" test |
| `TodayCareNotice` (today-cards order 0, `listUnreadRedFlags` live query) | 006 check-in save lands on Today and must show the same notice; inbox `/alerts` | Today | Med | The notice shows *every* unread red flag, including old days, until read. That is intended (AC29). 006 must not add a second notice component. | RTL + E2E `reaction-offline.spec` |
| Reactions as evidence (`EvidenceReaction`: `mealIds`, `notFoodRelated`, `deletedAt`) | 004 food detail (AC35 now has data); **009** reintroduction goals ("clean eatings in a row" = exposures without a linked reaction); **010** correlation and baseline | foods, goals, reports | **High** (contract) | Link states are final: linked (1–10 meals) or not food-related. Severity 0 still counts (B9), and 010 may filter. Group members are separate reactions, so one entry with 2 symptoms gives 2 `reactionIds` for the same meal. 009 and 010 must count *meals followed by a reaction*, not reactions, or groups will be double-counted. | `exposures.test.ts` (005 additions), `link-state.test.ts` |
| `MealMenuContribution` / `MealDetailContribution` | 008/009 may add meal actions; 010 "evidence for this meal" | meals | Low | Labels are passed pre-resolved (not keys). The menu renders inside the meal ⋯ sheet without axe coverage (nit). | RTL |
| `MealsRepository.listSuggestions` / `listEarlierByDay` | Reaction form; possibly 006 fluid views | meals | Low | Pages by `localDate` while iterating `eatenAt` descending. Meals logged in another zone can interleave days at boundaries (display only). | `meals-repository.suggestions.test.ts` |
| `settings.reactionWindowMinutes` (240/360/480/720) | Suggestions only. It is **not** used for evidence (only explicit links count) | reactions | Low | 010 must not reintroduce a timing window into correlation (ADR-0009 rev 3). | `window-setting.test.ts` |
| `settings.hiddenSymptomCodes` | Symptom chips; 010 symptom filters | reactions | Low | Hidden codes still show in history and reports. | Settings tests |
| Golden `v1.json` (edited) | 007 importer golden tests, 004/005 golden tests | export | Med | The file no longer represents the 004 shape exactly (SF-2). Each later spec editing it erodes the "every prior file imports" guarantee. | `golden-v1-004.test.ts` (now filtered), `golden-v1-005.test.ts` |
| `Reaction` schema (`symptomCode` = built-in or `custom:<id>`, `symptomGroup` snapshot, `entryGroupId`, `painLocation` / `vomitCount` refinements, `observedAt ≤ now + 5 min`) | 007 import validation and CSV `reactions.csv`; 009 metrics (`symptom.maxSeverity`, `reaction.count`); 010 | export, goals, reports | Med | Imported reactions referencing an unknown `custom:<id>` are still valid rows (the symptom check is service-only). 007 must import `customSymptoms` before `reactions`, or allow dangling codes. Group consistency relies on an equal `observedAt` (nit). | `reaction.test.ts`, `custom-symptom.test.ts` |

## Data impact
- **Existing user data affected?** None released. `reactions` and `customSymptoms` were empty v1 tables.
- **Migration needed?** No index change. Uses `reactions.observedAt | localDate | *mealIds` and `alerts.kind |
  status | [relatedType+relatedId]`.
- **Export format changed?** The shapes of `tables.reactions` and `tables.customSymptoms` are final for
  `exportVersion 1`. Red-flag alerts are exported with their rendered `message`. Golden `v1.json` was extended (see
  SF-2).
- **Permanent contracts introduced:**
  - Symptom codes and groups, pain locations.
  - Red-flag `ruleId`s and message keys.
  - The dedup key format `<ruleId>:<localDate>`.
  - Draft ids for the reaction form.
  - Threshold names in `RED_FLAG_THRESHOLDS` (values can be tuned).

## Required before merge
None of these block merging 005.
- **Recommended now:**
  - Decide and implement SF-1, so a remaining same-day trigger keeps its red-flag note.
  - Split the golden file (SF-2).
- **Before 006:**
  - Extend `RedFlagProvider` for check-ins (static only).
  - Reuse the dedup, recency and ordering helpers and the shared notice.
  - Compare the temperature threshold in its stored unit.
  - Define the edit and delete behavior for check-in-triggered alerts, consistent with SF-1.
- **Before 007:**
  - Import `customSymptoms` before `reactions`.
  - Keep `entryGroupId` members consistent (shared `observedAt`).
  - Keep the parent and child `deletedAt` equal.
  - The recency guard means imports never prompt.
  - Round-trip the golden files.
- **Before 009/010:** count meals followed by a reaction, not reaction rows, because groups count once per meal.
  Only explicit links count, never the window.
- **Manual checks on a device:**
  - Log a symptom in 6 taps.
  - Fever and bleeding notices: non-modal, screen-reader announced, no call link.
  - Dismiss marks every notice read.
  - Delete a symptom, then Undo.
  - VoiceOver and TalkBack on the symptom chips and the "Set severity for each" scales.

## Recommended regression run
```
npm ci
npm run lint && npm run lint:copy && npm run typecheck
npm test                     # 184 files / 1,446 tests at 005
npm run build
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers npx playwright test --project=mobile-390 --project=mobile-360
```
Targeted subsets:
- Red flags and reactions: `npx vitest run src/domain/alerts src/application/reactions src/application/alerts src/repositories/dexie src/domain/correlation src/domain/reactions src/domain/schemas`.
- Export: `npx vitest run src/application/transfer`.
- UI: `npx vitest run src/features/reactions src/features/alerts src/features/meals src/features/settings`.

E2E scenarios to keep green:
- `reaction-log.spec`: tap counts.
- `reaction-offline.spec`: offline red-flag notice.
- Axe on the reaction form and the care notice.
- The 001–004 suites.

Results at review time (2026-10-26):

| Check | Result |
|---|---|
| lint | Pass |
| lint:copy | Pass |
| typecheck | Pass |
| test | 1,446/1,446 pass |
| build | Pass |
| Chromium E2E | 138/138 pass |
