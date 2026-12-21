# 005 — Reactions (symptoms) with recent-meal suggestions and red-flag care prompts
Status: Draft   ·   Milestone: M1 (v1 Log-first MVP)   ·   Updated: 2026-10-24

Depends on: 001 (scaffold, drafts, Snackbar, Sheet), 002 (care team contacts), 004 (meals, food evidence, Alerts
inbox). Consumed by: 006 (shares the red-flag catalogue), 007 (export), 009 (symptom metrics), 010 (correlation).
Cross-cutting rules: spec 000 and `docs/ux/000-app-ui.md`.

## Problem
Symptoms after eating are the core signal the user needs to learn what they tolerate, but they happen 20 minutes to
6 hours after a meal, often while the user feels unwell. Logging must take ≤ 5 taps, let them say which meal(s) it
followed — or that it is not food-related (D3, D18; "Not sure" is not data and is not offered) — and capture what, how strong, when it started and how long
it lasted (D9). Some entries (fever, repeated vomiting, severe pain, bleeding) warrant a brief, calm, static note
suggesting the user mention it to their care team (D10, D17) without the app diagnosing, advising, or getting in
the way.

## Goals / Non-goals
**Goals**
- G1 Log a symptom linked to a recent meal in ≤ 5–6 taps (UX G2/F5).
- G2 Suggest meals from a linking window (default 360 min); multi-select; "Earlier meal…" picker for any older
  meal; or an explicit "Not food-related" classification. **A link choice is required** — no "Not sure" option (D18)
  (resolves grill **Q3**: default 6 h, user-adjustable 4/6/8/12 h).
- G3 Symptom reference list per D9 (4 groups) + "Bleeding" (confirmed 2026-10-24, D17) + custom symptoms.
- G4 Severity 0–10, onset, duration, pain location, vomiting count.
- G5 Light, static red-flag notices — a dismissible, non-modal inline notice after save — using the final v1
  thresholds (grill **Q1 resolved**, D17), stored as Alerts; never AI; no call button; never blocking. MVP is for
  personal use; red flags are not a release blocker.
- G6 Define the link semantics the correlation engine uses (ADR-0009, spec 010): explicit meal links only, no
  timing-only attribution (D18).

**Non-goals**
- Diagnosis, triage, emergency instructions, `tel:` links or call buttons (D10, UX D-8).
- Correlation percentages/baselines (spec 010); symptom goals (spec 009).
- Medication or wound tracking; photos.
- Check-in-based red-flag triggers (temperature, check-in pain, no BM/gas) — evaluated in spec 006 using the catalogue
  defined here.

## User stories & acceptance criteria

### S1 — As the patient, I want to log a symptom and link it to what I ate, quickly
- [x] AC1: Given I open `/log/reaction/new`, Then "When" defaults to Now (`observedAt = clock.now()`) with chips Now ·
  30 min ago · 1 h ago · Earlier… (native picker), and Save is disabled with the reason "Choose a symptom" until a
  symptom and a severity are chosen, then "Choose a meal or 'Not food-related'" until a link choice is made (D18).
- [x] AC2: Given live meals (any `mealType`, incl. drinks) with `eatenAt` in `[observedAt − W, observedAt]`
  (`W = settings.reactionWindowMinutes`, default 360), When the form renders, Then they are listed newest first as cards
  "Lunch · 12:40 PM · 1 h 15 min ago" + item names, none pre-selected (even if only one); meals after `observedAt`
  are never listed.
- [x] AC3: Given I change "When" to 1 h ago, Then the suggestion list is recomputed for the new `observedAt` and any
  selected meal now outside the list stays selected and visible (marked "outside the usual window").
- [x] AC4: Given I tap "Earlier meal…", Then a picker sheet lists live meals with `eatenAt < observedAt − W` grouped by
  local day, newest first, with a date jump (native date picker) and no age limit; choosing one or more adds them to
  the selection (shown with "outside the usual window"). If the meal isn't logged yet, "+ Log that meal" opens the meal
  form (reaction draft kept) and returns with the new meal selected.
- [x] AC5: Given I select two meal cards and save, Then each created Reaction has `mealIds` = both ids,
  `notFoodRelated = false`.
- [x] AC6: Given I tap "Not food-related", Then all meal selections clear and on save `mealIds = []`,
  `notFoodRelated = true`; selecting a meal clears the chip. There is no "Not sure" option (D18).
- [x] AC7: Given I have chosen a symptom and severity but no meal and not "Not food-related", Then Save stays disabled
  with the inline reason "Choose a meal or 'Not food-related'"; nothing is saved with an unknown link.
- [x] AC8: Given I open `/log/reaction/new?meal=<mealId>` (meal card ⋯ → "Log symptom after this"), Then that meal is
  pre-selected even if outside the window, and the path ⋯ → Log symptom → symptom → severity → Save is 5 taps.
- [x] AC9: Given no meals in the window, Then the list shows "No meals logged in the last <W h> hours." with
  "Earlier meal…" and "Not food-related".
- [x] AC10: Given Add → Symptom → meal card → symptom chip → severity → Save, Then the reaction is saved in 6 taps and a
  snackbar "Symptom saved." appears (if a red flag fires, the inline notice of S4 is shown instead).

### S2 — As the patient, I want to pick what I'm feeling from familiar words, or add my own
- [x] AC11: Given the form, Then symptom chips are grouped: "Stomach & digestion — upper" (`upper_gi`), "Bowel — lower"
  (`lower_gi`), "Pain & surgical site" (`pain_site`), "Whole body" (`systemic`), then "Yours" (custom), with the exact
  codes and labels in §Data "Symptom reference"; hidden symptoms are not shown.
- [x] AC12: Given I select Bloating and Gas with one severity 4, When I save, Then two Reactions are created sharing
  `observedAt`, `mealIds`, `notFoodRelated`, `onsetMinutes`, `durationMinutes`, `notes`, severity 4, and the same
  `entryGroupId`; a single-symptom save has no `entryGroupId`.
- [x] AC13: Given I turn on "Set severity for each", Then one ScalePicker per selected symptom appears and each Reaction
  stores its own severity; Save requires every selected symptom to have a severity.
- [x] AC14: Given I tap "+ Add symptom", enter "Gurgling" and pick group Lower GI, When I save the reaction, Then a
  `CustomSymptom` (`name`, `nameKey`, `group: 'lower_gi'`) is created in the same transaction and the Reaction has
  `symptomCode = 'custom:<id>'`, `symptomGroup = 'lower_gi'`.
- [x] AC15: Given I try to add a custom symptom whose `nameKey` equals a live custom symptom or a built-in label's
  normalized form (e.g. "bloating"), Then no new symptom is created and the existing one is selected instead.
- [x] AC16: Given `/more/symptoms`, Then I can rename a custom symptom (code unchanged; history shows the new name), hide
  or unhide any built-in or custom symptom (stored in `settings.hiddenSymptomCodes`), and delete a custom symptom only
  if no Reaction (live or deleted) uses it; past reactions with a hidden symptom still display its label.

### S3 — As the patient, I want to record how strong it was, when it started, how long it lasted and where
- [x] AC17: Given the severity ScalePicker, Then it is unset by default, anchors read "0 = Barely there · 10 = Worst",
  and the selected value is announced with its word (UX §3.5).
- [x] AC18: Given exactly one meal is selected, Then onset shows "About 1 h 15 min after Lunch" computed as
  `round((observedAt − eatenAt)/1 min)` and stored in `onsetMinutes` unless changed (typed minutes 0–10,080); Given
  several meals, Then it is computed from the most recent selected meal; Given Not food-related, Then the onset section
  is hidden and `onsetMinutes` is absent. (No onset "Not sure" bucket — onset always derives from the linked meal.)
- [x] AC19: Given "How long?" chips Still going · <30 min · 30–60 min · 1–3 h · 3 h+ · Custom, Then they store absent ·
  15 · 45 · 120 · 180 · typed minutes (0–10,080) in `durationMinutes`.
- [x] AC20: Given I select Belly pain, Incision pain or Bleeding, Then "Where?" appears automatically (not inside More
  details) with the PainLocation chips from §Data; "Stoma" is shown only when the ostomy module is enabled; single
  select; stored in `painLocation`.
- [x] AC21: Given I select Vomiting, Then "How many times?" appears automatically with a stepper defaulting to 1
  (range 1–50) stored in `vomitCount` on the vomiting Reaction only.
- [x] AC22: Given `painLocation` on a non-`pain_site` symptom or `vomitCount` on a non-vomiting symptom, Then
  `ReactionSchema` rejects the record.

### S4 — As the patient, I want a light, calm note when something I logged may be worth mentioning to my care team
- [x] AC23: Given I save a reaction whose `symptomCode = 'systemic.fever'`, Then a red-flag Alert
  (`kind: 'red_flag'`, `source: 'static'`, `ruleId: 'redflag.fever'`, `relatedType: 'reaction'`, `relatedId` = that
  reaction, `dedupKey: 'redflag.fever:<localDate>'`, `messageKey: 'redflag.fever.symptom'`) is created in the same
  transaction and the red-flag notice (AC27) is shown after save.
- [x] AC24: Given vomiting reactions with Σ(`vomitCount ?? 1`) ≥ 3 in the 24 h ending at the new reaction's
  `observedAt`, When I save the reaction that reaches the threshold, Then `redflag.vomiting_repeated` fires with
  params `{count}`; at 2 it does not.
- [x] AC25: Given a `pain_site` symptom other than Bleeding (built-in or custom) with severity ≥ 8, Then
  `redflag.severe_pain` fires; at severity 7 it does not.
- [x] AC26: Given `pain_site.bleeding` at any severity, Then `redflag.bleeding` fires.
- [x] AC27: Given a red flag fires, Then after save a **non-modal inline notice** (compact Care AlertCard, UX §6.6)
  appears at the top of the screen the user lands on: one short line per rule (B7, e.g. "Noted: bleeding. Consider
  mentioning it to your care team."), a `meta` line "Saved to Notes & prompts.", a "Details" text link to
  `/alerts/:alertId`, and a Dismiss (✕, accessible name "Dismiss note") control. It is `role="status"` /
  `aria-live="polite"`, moves no focus, has no scrim, never blocks any other control, does not auto-dismiss, and
  contains no `tel:` link or call button.
- [x] AC28: Given the alert detail `/alerts/:alertId` of a red flag, Then it shows the stored message and care-team
  contacts from the profile as plain selectable text; Given no contacts, Then it shows "You haven't added care team
  contacts. You can add them in More → Care team." as a text link.
- [x] AC29: Given I tap Dismiss (or open Details), Then the Alert gets `status: 'read'`, `readAt`; until then the same
  compact notice stays at the top of Today (not a full card, never modal).
- [x] AC30: Given a live red-flag Alert with the same `dedupKey` (same rule, same local day) already exists, When
  another qualifying reaction is saved, Then no new Alert is created; if the existing Alert is still unread the notice
  is shown again, if read no notice is shown.
- [x] AC31: Given a reaction with `observedAt` more than 48 h before now (backfill), Then no red-flag rule is evaluated
  for it.
- [x] AC32: Given several rules fire at once, Then one notice shows each rule's line in rule order (bleeding, severe
  pain, fever, vomiting) with a single Dismiss, and one Alert per rule is stored (Dismiss marks all of them read).
- [x] AC33: Given a red-flag message, Then it is produced only by `domain/alerts/red-flag-rules.ts` + `messages.ts`
  (static); the type system forbids any other provider for `kind: 'red_flag'`, and the text contains none of the
  banned words (UX §9: "emergency", "call 911", "infection", "should", "diagnos").

### S5 — As the patient, I want to review and fix symptoms later
- [x] AC34: Given `/log/reaction/:reactionId` for a grouped reaction, Then the form shows the whole group; changes to
  shared fields apply to all live members; adding a symptom creates a member with the same `entryGroupId`; removing one
  soft-deletes that member together with its Alerts (same `deletedAt`; user decision 2026-10-26).
- [x] AC35: Given I edit a reaction so a red-flag rule newly holds (and passes dedup/recency), Then the Alert is created
  and the notice shown; Given I edit so a rule no longer holds for a symptom that stays in the entry, Then the Alert
  moves to another live entry of that day that still meets the rule, or — if none — is kept unchanged (it records what
  was shown); a symptom removed by the edit is handled like a delete (B6 re-homing; user decision 2026-10-26).
- [x] AC36: Given I delete a reaction (or group), Then it and its Alerts are soft-deleted in one transaction with an
  Undo snackbar "Symptom deleted."; Undo restores both — except that a red-flag Alert moves to another live entry of
  its day that still meets the rule instead of being deleted, and Undo never leaves two live Alerts for one rule/day
  (B6 re-homing; user decision 2026-10-26).
- [x] AC37: Given a linked meal is later deleted, Then the reaction keeps its `mealIds`, the detail shows "Meal
  deleted" for it, and evidence/correlation ignore the deleted meal.
- [x] AC38: Given the Journal/Today timeline, Then a reaction row reads "Bloating · 4/10 · after Lunch" (or "· not
  food-related"); a group shows "Bloating, Gas · 4/10".

### S6 — As the patient, I want to choose how far back meals are suggested
- [x] AC39: Given `/more/preferences` → "Linking symptoms to meals", Then I can choose 4 h · 6 h · 8 h · 12 h
  (240/360/480/720 → `settings.reactionWindowMinutes`), default 6 h; the change applies to suggestions (and the
  reintroduction waiting window, spec 009) immediately and never rewrites stored `mealIds`; evidence and correlation
  use explicit links only, so they don't change (D18).

## Data
Field definitions: `docs/platform/DATA_MODEL.md` §3.2 (Settings), §3.7 (Reaction), §3.8 (CustomSymptom), §3.12 (Alert).

### Entities touched
`Reaction`, `CustomSymptom`, `Alert` (red flags), `Settings` (`reactionWindowMinutes`, `hiddenSymptomCodes`),
`Meal` (read), `PatientProfile` (read: `careTeam`, `ostomy`), `drafts` (`form:reaction-new`,
`form:reaction-edit:<id>`).

### DATA_MODEL change required
All additive and pre-release (land in Dexie v1 / `exportVersion 1`; **no migration**; after first release they would
need a Dexie upgrade + importer step).

| # | Change | Type / validation | Why |
|---|---|---|---|
| DM-005-1 | `Reaction.entryGroupId?: Uuid` | set on every member when ≥ 2 symptoms are saved together; not indexed (group loaded by `observedAt` index + filter, members share `observedAt`) | UX D-4; DATA_MODEL §3.7 "[spec 005 may add a groupId]" |
| DM-005-2 | `Reaction.vomitCount?: int` | 1–50; allowed only when `symptomCode = 'upper_gi.vomiting'` | UX D-7; "repeated vomiting" rule |
| DM-005-3 | Symptom code **`pain_site.bleeding`** added | additive reference code; **confirmed by the user 2026-10-24** (D17; Q-UX-5 resolved) | D10 needs it; D9 omits it |
| DM-005-4 | `PainLocation` finalized: `upper_abdomen, lower_center, lower_left, lower_right, incision, stoma, rectal, back, other` | replaces "e.g." list (adds `stoma`) | UX §6.5 chips + DATA_MODEL list merged |
| DM-005-5 | `Settings.hiddenSymptomCodes: Code[]` | default `[]`; built-in codes or `custom:<id>` | UX `/more/symptoms` hide built-in/custom |
| DM-005-6 | Schema refinements on `Reaction`: `notFoodRelated ⇔ mealIds.length = 0` (D18: every reaction is linked to 1–10 meals or explicitly not food-related); `mealIds` ≤ 10, distinct; `painLocation` only for `pain_site.*`; `vomitCount` only for vomiting | Zod `.superRefine` | unambiguous link states |
| DM-005-7 | `Settings.reactionWindowMinutes` UI-restricted to {240, 360, 480, 720} | schema range 60–1440 unchanged (imports of other values stay valid) | resolves Q3 |
| DM-005-8 | **`Reaction.linkUnsure` removed; replaced by `Reaction.notFoodRelated: boolean`** (required) | no existing field held "Not food-related" (it was encoded as `mealIds = []` + `linkUnsure = false`), so a new explicit field is added; pre-release → no migration | D18: "Not sure" is not data |

### Symptom reference (`domain/reference/symptoms.ts`; codes are persistent contracts — ADR-0013)
| Group code (UI heading) | Code | Label (UX chip) | Notes |
|---|---|---|---|
| `upper_gi` (Stomach & digestion — upper) | `upper_gi.nausea` | Nausea | |
| | `upper_gi.vomiting` | Vomiting | reveals count |
| | `upper_gi.reflux` | Reflux/heartburn | |
| | `upper_gi.early_fullness` | Early fullness | |
| | `upper_gi.low_appetite` | Low appetite | D9 "loss of appetite" |
| `lower_gi` (Bowel — lower) | `lower_gi.bloating` | Bloating | |
| | `lower_gi.gas` | Gas | |
| | `lower_gi.cramping` | Cramping | |
| | `lower_gi.diarrhea` | Diarrhea | |
| | `lower_gi.constipation` | Constipation | |
| | `lower_gi.urgency` | Urgency | |
| | `lower_gi.lars_clustering` | Clustering | a11y description "frequent small bowel movements or leakage (LARS)" — covers D9 "incontinence/clustering" |
| `pain_site` (Pain & surgical site) | `pain_site.abdominal_pain` | Belly pain | reveals location |
| | `pain_site.incision_pain` | Incision pain | reveals location |
| | `pain_site.bleeding` | Bleeding | confirmed (D17); reveals location ("Where?") |
| `systemic` (Whole body) | `systemic.fatigue` | Tired | |
| | `systemic.dizziness` | Dizzy | |
| | `systemic.dumping` | Sweaty/racing heart | a11y description "after eating" (D9 dumping) |
| | `systemic.fever` | Fever | |

PainLocation labels: Upper belly · Lower middle · Lower left · Lower right · Incision · Stoma (ostomy module only) ·
Rectal/bottom · Back · Other.

### Indexes
None new. Uses `reactions.observedAt | localDate | *mealIds`, `meals.eatenAt`, `customSymptoms.nameKey`,
`alerts.status | kind | [relatedType+relatedId]`.

### Export / import impact
- JSON: `reactions` (incl. `entryGroupId`, `vomitCount`), `customSymptoms`, `settings.hiddenSymptomCodes`, red-flag
  `alerts`. Import recomputes `localDate`, validates DM-005-6 refinements; merge remaps `custom:<id>` codes on
  natural-key match (spec 007).
- CSV: `reactions.csv` with `symptom_code` + `symptom_label`, `symptom_group` + label, `link_status`
  (`linked|not_food_related`), `not_food_related` (true/false), `meal_ids` (`;`-joined), `pain_location` + label, `vomit_count`,
  `entry_group_id`; `custom_symptoms.csv`; `alerts.csv`.
- Golden v1 fixture includes: a grouped pair, a custom symptom, each link state, a vomiting reaction with count, a
  red-flag Alert.

## Behavior & rules

**B1 — Link states** (single source for 004 evidence, 009 reintroduction and 010 correlation; D18):
| State | `mealIds` | `notFoodRelated` | Counts as "followed by reaction" for a meal |
|---|---|---|---|
| Linked | 1..10 ids | false | yes, for each listed live meal only, regardless of time |
| Not food-related | [] | true | never |
There is no third state: "Not sure" was removed (D18) and nothing is ever attributed to a meal by timing alone.
Matches ADR-0009 rev 3.

**B2 — Suggestion query.** `meals.listBetween(observedAt − W, observedAt)` on `eatenAt`, live only, sorted `eatenAt`
desc. "Earlier meal…" pages `meals.listBetween(…, observedAt − W)` by local day (no lower bound). Relative label "x h y min before" uses instant
difference (DST-safe). Budget < 30 ms.

**B3 — Duration buckets** stored as representative minutes (AC19); onset is computed from the linked meal (AC18); detail view shows the bucket label when
the value equals a representative, else "about N min". `onsetMinutes` is display data only; correlation uses instants
(ADR-0009).

**B4 — Grouping.** `entryGroupId = ids.uuid()` when ≥ 2 symptoms; shared fields: `observedAt`, `tz`, `mealIds`,
`notFoodRelated`, `onsetMinutes`, `durationMinutes`, `notes`. Per member: `symptomCode`, `symptomGroup`, `severity`,
`painLocation` (only pain_site members), `vomitCount` (only vomiting). Editing `observedAt` updates all members and
recomputes `localDate`.

**B5 — Validation** (`ReactionSchema`): `observedAt ≤ now + 5 min`; `severity` int 0–10 required; `symptomGroup` must
equal the built-in code's group or the custom symptom's group; DM-005-6 refinements; `mealIds` must reference meals
existing at save time with `eatenAt ≤ observedAt + 5 min` (service check; violation → inline "That meal is after
the symptom time").

**B6 — Red-flag catalogue** (`domain/alerts/red-flag-rules.ts`; thresholds in one constant object
`RED_FLAG_THRESHOLDS`; **final v1 defaults — grill Q1 resolved 2026-10-24, D17**; kept in this one constants module
so they can be tuned later without touching rules or UI). Rules triggered by check-in data are evaluated by spec 006
against the same catalogue.

| ruleId | Trigger (reaction-based, this spec) | Trigger (check-in, spec 006) | v1 threshold | dedupKey |
|---|---|---|---|---|
| `redflag.bleeding` | `pain_site.bleeding`, any severity | — | any | `redflag.bleeding:<localDate>` |
| `redflag.severe_pain` | any `pain_site.*` (built-in or custom) except bleeding with `severity ≥ T` | `DailyHealth.pain ≥ T` | T = 8 (D10) | `redflag.severe_pain:<localDate>` |
| `redflag.fever` | `systemic.fever`, any severity | `temperature ≥ T` | T = 38.0 °C (100.4 °F) | `redflag.fever:<localDate>` |
| `redflag.vomiting_repeated` | Σ `vomitCount ?? 1` over live vomiting reactions with `observedAt ∈ (t − 24 h, t]` ≥ T | — | T = 3 per 24 h | `redflag.vomiting_repeated:<localDate>` |
| `redflag.no_bm_gas` | — | defined in spec 006 | N = 3 days (bowel) / 1 day (ostomy), spec 006 | spec 006 |

Evaluation rules:
- Synchronous inside `ReactionService.logReaction/updateReaction` (ADR-0010: must be visible in the save response).
- `localDate` in dedupKeys = the triggering record's `localDate`; at most one live Alert per (rule, day) across
  reactions and check-ins (e.g. fever symptom + high temperature the same day → one fever Alert).
- Recency guard: only records with `observedAt ≥ now − 48 h` (reactions) or `localDate ≥ today − 2` (check-ins) are
  evaluated (`RED_FLAG_RECENT_HOURS = 48`), so backfills and imports never prompt about old days.
- Edits: a rule newly true → evaluate as new (dedup + recency).
- **Re-homing (user decision 2026-10-26; generic — 006 applies the same rule to its check-in entries):** one live
  Alert exists per (rule, local day) and relates to one entry. When that entry leaves the day — it is deleted, or a
  group edit removes that symptom — or an edit means it no longer meets the rule, the day's rule is re-checked against
  the other live entries of that day (oldest first). If one still qualifies, the Alert moves to it: same Alert, same
  `dedupKey`, its `status`/`readAt` and stored `message` kept, no new notice, never a duplicate. If none qualifies:
  a deleted/removed entry's Alert is soft-deleted with it (same `deletedAt`), and an edited entry's Alert is kept
  unchanged (it records what was shown).
- Undo of a delete restores the entry and the Alerts carrying its `deletedAt`, except a red-flag Alert whose
  `dedupKey` already has a live Alert (moved or created since): never two live Alerts for one rule/day (UX §6.9).

**B7 — Static wording** (`domain/alerts/messages.ts`; **final v1 wording, D17**). Pattern per UX §6.6: one short
line per rule — "Noted: <logged fact>. Consider mentioning it to your care team." No heading, no reassurance
paragraph.
| messageKey | Text (stored rendered in `message`; params in `messageParams`) |
|---|---|
| `redflag.bleeding` | "Noted: bleeding. Consider mentioning it to your care team." |
| `redflag.severe_pain` | "Noted: {symptom} at {severity}/10. Consider mentioning it to your care team." — `{symptom}` is the built-in chip label in lower case ("Noted: belly pain at 8/10. …") or a custom symptom's exact name (user decision 2026-10-26) |
| `redflag.fever.symptom` | "Noted: fever. Consider mentioning it to your care team." |
| `redflag.fever.temperature` (spec 006) | "Noted: temperature {value} {unit}. Consider mentioning it to your care team." |
| `redflag.vomiting_repeated` | "Noted: vomiting {count} times in 24 hours. Consider mentioning it to your care team." |
Contacts are rendered live from the profile on the alert detail only (not in the notice, not stored in `message`).
No exclamation marks, no "emergency", no instructions, no diagnosis, no AI, no personalization beyond the logged fact.

**B8 — Custom symptoms.** `nameKey = normalizeName(name)` (spec 004); uniqueness vs live custom symptoms and built-in
label keys (AC15); group fixed at creation (reactions snapshot `symptomGroup`); rename changes `name`/`nameKey` only.
Custom symptoms participate in red-flag rules only via `redflag.severe_pain` when their group is `pain_site`.

**B9 — Edge cases.** Midnight/DST: `localDate` from `observedAt` + tz; 24 h vomiting window uses instants. Travel:
stored tz kept. Offline: fully works. Reaction with severity 0 is allowed (counts in evidence; spec 010 may filter with
`minSeverity`). Ostomy module off → "Stoma" location hidden but existing values still display.

## UX notes
Authoritative: `docs/ux/000-app-ui.md` §3.5 (ScalePicker, AlertCard care variant, DateTimeField), §5 F5/F6, §6.5,
§6.6, §6.9 (inbox), §6.12 (`/more/symptoms`, `/more/preferences`), §11 D-4, D-5, D-7, D-8, D-9, D-14, D-15.
Routes: `/log/reaction/new` (`?meal=<mealId>`), `/log/reaction/:reactionId`, `/alerts`, `/alerts/:alertId`,
`/more/symptoms`, `/more/preferences` (linking window section).
Deltas introduced here (UX doc to be updated): "Where?" also shows for Bleeding; PainLocation adds Upper belly and
Rectal/bottom and renames "Center" to "Lower middle"; no "Not sure" link option and Save disabled until a meal or
"Not food-related" is chosen (AC7, D18); "Earlier meal…" picker replaces "Show earlier meals"; the red-flag prompt is a light non-modal inline notice, not a sheet (D17; UX
§5 F6, §6.6 and D-9 updated).

## Safety & privacy
- Red flags: light, dismissible, non-modal inline notice only; static wording; no call button or `tel:` link; never
  AI; stored as Alert (`health-data-privacy.md`, D10). Thresholds and wording are final v1 defaults (Q1 resolved
  2026-10-24, D17); the MVP is for personal use and red flags do not block release.
- Copy never diagnoses ("You may have an infection" is banned); severity scale has no red/green coloring.
- Symptoms are never sent anywhere (also not to the v3 AI provider — `StageCheckInput` has no symptom field).
- Routes carry only UUIDs; no symptom names in URLs/titles/logs.

## Technical Design
Baseline: ARCHITECTURE §6.2 (reaction sequence), §7 (events), §9 (correlation), §10 (red-flag provider), §12 (time);
ADR-0005, 0008, 0009, 0010, 0013.

**Domain (pure)**
| Module | Exports |
|---|---|
| `domain/schemas/reaction.ts`, `custom-symptom.ts`, `settings.ts` | schemas incl. DM-005 changes |
| `domain/reference/symptoms.ts` | `SYMPTOMS`, `SYMPTOM_GROUPS`, `PAIN_LOCATIONS`, `groupOf(code)` |
| `domain/reactions/link-state.ts` | `linkState(r): 'linked' \| 'not_food_related'` (B1) |
| `domain/reactions/onset.ts` | `onsetFromMeals(observedAt, meals)`, bucket maps (B3) |
| `domain/alerts/red-flag-rules.ts` | `RED_FLAG_THRESHOLDS`, `evaluateReactionRedFlags(ctx): RedFlagHit[]`, `evaluateCheckInRedFlags(ctx)` (used by 006) |
| `domain/alerts/messages.ts` | static red-flag templates (B7) |

```ts
// illustrative
interface RedFlagHit { ruleId: RedFlagRuleId; messageKey: string; params: Record<string,string>;
  relatedType: 'reaction' | 'daily_health' | 'day'; relatedId: string; localDate: LocalDate; dedupKey: string }
interface ReactionRedFlagContext { saved: Reaction[]; recentVomiting: Reaction[]; now: Date }  // recentVomiting = last 24 h
```

**Repositories**: `ReactionsRepository` (`listByLocalDate`, `listBetween(from,to)` on `observedAt`, `listByMeal`
(`*mealIds`), `listGroup(entryGroupId, observedAt)`); `CustomSymptomsRepository` (`findByNameKey`);
`AlertsRepository.findLiveByDedupKey(key)` (scan of `kind = red_flag` live rows; ≤ hundreds).

**Application**
```ts
// illustrative
interface ReactionService {
  logReaction(draft: ReactionDraft): Promise<{ reactions: Reaction[]; redFlags: Alert[]; showNotice: boolean }>;
  updateGroup(groupOrId: string, draft: ReactionDraft): Promise<{ reactions: Reaction[]; redFlags: Alert[]; showNotice: boolean }>;
  delete(groupOrId: string): Promise<void>; restore(groupOrId: string): Promise<void>;
}
interface AlertService { markRead(id: string): Promise<void>; markAllRead(kind?: AlertKind): Promise<void> }
interface CustomSymptomService { create(name: string, group: SymptomGroup): Promise<CustomSymptom>; rename(id: string, name: string): Promise<void>; deleteIfUnused(id: string): Promise<void> }
```
`logReaction` tx (`reactions, customSymptoms, alerts, changes`): create custom symptom if new → build members (derive
`localDate`, group id) → `ReactionSchema.parse` each → load 24 h vomiting window → `evaluateReactionRedFlags` → dedup
against live alerts → put → commit → emit `reaction.saved {id, localDate}` per member. `showNotice` = any hit created
or any matching existing Alert still unread (AC30).

**Events**: emits `reaction.saved | reaction.deleted | reaction.restored`; consumers: goals (009). `settings.updated`
on window change.

**Features**: `features/reactions` (ReactionForm, MealSuggestionList, SymptomChips,
`useMealSuggestions`, `useReactionDraft`), `features/alerts` (inbox, `RedFlagNotice` inline notice, and the unread
notice at the top of Today via `index.ts`
contribution), `features/settings` (linking window, symptoms manager). Module `reactions` (required) contributes the
Quick-add Symptom tile, routes, `exportTables: ['reactions','customSymptoms']`.

## Test plan
| ID | Level | Case | ACs |
|---|---|---|---|
| T1 | RTL | defaults, Save reason | AC1 |
| T2 | Repo + unit | window query boundaries: `eatenAt = observedAt − W` included, `observedAt + 1 ms` excluded, drinks included, deleted excluded, DST fixture | AC2 |
| T3 | RTL | changing "When" recomputes; out-of-window selection retained & labeled | AC3 |
| T4 | RTL + repo | "Earlier meal…" picker: lists meals older than the window by day, no age cap, date jump, multi-select, "+ Log that meal" round trip keeps draft | AC4 |
| T5 | Service | multi-meal link | AC5 |
| T6 | RTL + unit | Not food-related vs meal selection mutual exclusion; no "Not sure" chip in DOM; `linkState` | AC6 |
| T7 | RTL + unit | no link choice → Save disabled with reason; schema rejects `mealIds = []` with `notFoodRelated = false` and meals with `notFoodRelated = true` | AC7, DM-005-6 |
| T8 | E2E | from meal card: 5 taps, preselected | AC8 |
| T9 | RTL | empty window state (Earlier meal…, Not food-related; no Not sure) | AC9 |
| T10 | E2E (390×844) | Add → Symptom → meal → chip → severity → Save = 6 taps; snackbar | AC10 |
| T11 | RTL | groups, codes, labels, hidden excluded | AC11 |
| T12 | Service | grouped save: shared fields, `entryGroupId`; single has none | AC12 |
| T13 | RTL + service | per-symptom severity | AC13 |
| T14 | Service | custom symptom created in same tx; code format | AC14 |
| T15 | Service | custom dedupe vs custom & built-in | AC15 |
| T16 | RTL + service | rename, hide/unhide, delete-if-unused | AC16 |
| T17 | RTL (a11y) | ScalePicker unset, announced value | AC17 |
| T18 | Unit | onset auto (single, multiple, DST), hidden for not-food-related | AC18 |
| T19 | Unit | duration buckets | AC19 |
| T20 | RTL | location shown for belly/incision/bleeding; stoma only with ostomy module | AC20 |
| T21 | RTL | vomiting count stepper | AC21 |
| T22 | Unit | schema refinements reject invalid combos | AC22 |
| T23 | Unit + service | fever symptom → alert fields & notice | AC23 |
| T24 | Unit | vomiting Σ count 2 vs 3, 24 h boundary, deleted excluded, counts default 1 | AC24 |
| T25 | Unit | severe pain 7 vs 8, custom pain_site, bleeding excluded from pain rule | AC25 |
| T26 | Unit | bleeding any severity | AC26 |
| T27 | RTL (a11y) | notice is non-modal: `role="status"`, no focus move, no scrim, other controls stay operable; no `tel:`/dial button (DOM assertion); no auto-dismiss; exact B7 line | AC27 |
| T28 | RTL | alert detail lists contacts as plain text; empty care team copy | AC28 |
| T29 | Service + RTL | Dismiss/Details → read; compact notice on Today until read | AC29 |
| T30 | Service | dedup per rule/day; unread → reshow notice; read → no notice | AC30 |
| T31 | Unit | recency guard 48 h | AC31 |
| T32 | RTL + service | multiple rules: one notice, line order, one alert each, single Dismiss marks all read | AC32 |
| T33 | Unit + lint/type test | provider typing forbids AI for red_flag; banned-word scan of templates | AC33 |
| T34 | Service | group edit/add/remove member | AC34 |
| T35 | Service | edit newly crossing vs no longer crossing | AC35 |
| T36 | Service | delete/undo cascade to alerts | AC36 |
| T37 | Service + unit | deleted linked meal ignored by `foodEvidence`; detail label | AC37 |
| T38 | RTL | timeline row copy for each link state and group | AC38 |
| T39 | RTL + service | window setting options; suggestions recomputed; evidence unchanged; `mealIds` untouched | AC39 |
| T40 | Export | golden fixture round-trip with DM-005 fields | Export impact |
| T41 | E2E offline | log reaction with red flag offline; no network requests | Safety |

## Open questions
| # | Question | Owner | Resolution |
|---|---|---|---|
| Q1 (grill) | Red-flag thresholds and final wording | User | **Resolved 2026-10-24 (D17):** fever 38.0 °C/100.4 °F (or Fever symptom), vomiting ≥ 3 in 24 h, pain ≥ 8, bleeding any adopted as v1 defaults; light inline notice with B7 wording; not a release blocker. |
| Q3 (grill) | Linking window default / configurable | spec 005 | **Resolved (proposal)**: 360 min default; user-selectable 4/6/8/12 h in Preferences. |
| Q-UX-5 | Confirm "Bleeding" symptom and its placement in Pain & surgical site | User | **Resolved 2026-10-24 (D17):** confirmed; `pain_site.bleeding` kept |
| Q-005-1 | Re-prompt policy: one Alert per rule per local day; reshow only while unread. Should a second severe episode the same day prompt again? | User + care team | Proposed: no |
| Q-005-2 | 48 h recency guard for red flags on backfilled entries — acceptable? | User | Proposed: yes |
| Q-005-3 | No link choice → saved as "Not sure" (vs forcing a choice, +1 tap). | User | **Resolved 2026-10-24 (D18):** "Not sure" removed; a meal link or "Not food-related" is required (Save disabled until chosen) |
| Q-005-4 | Bleeding location reuses `painLocation` (field name is broader than its meaning). Rename to `location` before v1 ships? | Architect | **Architect ruling:** keep `painLocation` (pre-release rename not worth the churn); documented as covering bleeding location. |
| Q-005-5 | Should exercise "pain during ≥ 8" (spec 008) join `redflag.severe_pain`? | spec 008 | Catalogue supports it |
| Q-005-6 | **Conflict with ADR-0009** timed definition (includes not-food-related). B1 excludes it; ADR-0009 amendment needed (same as Q-004-5). | Architect / spec 010 | **Superseded 2026-10-24 (D18):** timed matching removed; explicit links only (ADR-0009 rev 3). |
| Q-005-7 | Should "incontinence/leakage" be its own code instead of folded into `lower_gi.lars_clustering`? Adding later is free; splitting later needs a migration. | User | |
