# 006 — Daily check-in (scales, sleep, bowel/ostomy, body, fluids)
Status: Draft   ·   Milestone: M1 (v1 Log-first MVP)   ·   Updated: 2026-10-24

Depends on: 001 (scaffold, ScalePicker, module registry), 002 (profile → ostomy/bowel module defaults, care team),
004 (fluid auto-sum `fluidAutoMl`), 005 (red-flag catalogue, red-flag inline notice). Consumed by: 007 (export),
009 (`checkin.*`, `fluids.ml`, `body.weight` metrics), 010 (trends). Cross-cutting rules: spec 000 and
`docs/ux/000-app-ui.md`.

## Problem
Recovery shows up day to day — energy, pain, sleep, bowel or ostomy function, weight, temperature, hydration — and
the care team asks about exactly these. The user needs a once-a-day check-in that takes ~20 seconds when they're
tired, can be filled in partially, can be corrected for past days, and quietly shows a light, dismissible note when a
value may be worth mentioning to the care team (D10, D11, D17).

## Goals / Non-goals
**Goals**
- G1 Minimal check-in (5 scales) in ≤ 6 taps from the Today card (UX G3/F7); all sections optional; autosave.
- G2 D11 fields: overall, energy, pain, mood, appetite (0–10); sleep hours + quality; bowel (BM count, Bristol, gas)
  **or** ostomy output (module-driven); weight; temperature; fluids auto-summed with override; notes.
- G3 Resolve the ostomy-output data gap (UX D-6) and the sleep-quality scale (DATA_MODEL "[spec 006]").
- G4 Check-in red flags: temperature, pain ≥ 8, and "no BM/gas for N days" (D10; final v1 thresholds, Q1 resolved
  2026-10-24, D17), shown as the light non-modal notice of spec 005 AC27.
- G5 Edit any past day; never a future day; no guilt for missing days.

**Non-goals**
- Reminders/notifications (D15). Trends/charts (spec 010). Goal evaluation (spec 009).
- Medication, wound, stoma-skin tracking (future modules).
- Health-app import of weight/sleep (not planned).

## User stories & acceptance criteria

### S1 — As the patient, I want a quick check-in that saves as I go
- [x] AC1: Given no check-in for today, When I tap the Today card "How are you today? [Check in ▸]", Then
  `/log/checkin/<today>` opens (today = local date in `clock.tz()`), headed "Check-in · Oct 24" with "Everything is
  optional. Saves as you go."
- [x] AC2: Given I set Overall, Energy, Pain, Mood, Appetite and tap Done, Then one `DailyHealth` row exists for that
  `localDate` with those 5 values, and the path took 6 taps from the Today card.
- [x] AC3: Given I set one field, When 500 ms pass without further changes, Then the row is upserted (created on first
  value) without pressing Done; closing the app afterwards loses nothing.
- [x] AC4: Given every ScalePicker, Then it is unset by default (never prefilled, no anchoring), shows anchors —
  positive scales (overall, energy, mood, appetite) "0 Very low … 10 Very good", pain "0 No pain … 10 Worst
  imaginable" — and "Clear" returns the field to unset (`undefined`).
- [x] AC5: Given a check-in where I clear every field, When autosave runs, Then the row is soft-deleted (a row must have
  ≥ 1 measure); setting a field again revives that same row (same `id`, `deletedAt` removed).
- [x] AC6: Given today's check-in exists, Then the Today card shows the compact "☀ Checked in · Overall 6 · Pain 3
  [Edit]" (fields shown only if set) and the Quick-add Check-in tile shows "Done ✓" (still opens the form).
- [x] AC7: Given a section is filled, When I reopen the check-in, Then that section is collapsed to a summary ("Sleep ·
  7.5 h · Good ✎") that expands on tap.

### S2 — As the patient, I want to record sleep
- [x] AC8: Given the Sleep section, Then hours use a stepper (step 0.5, typed values to 0.25, range 0–24) and a chip
  "Same as last (7.5 h)" copies `sleepHours` from the most recent earlier `localDate` (within the previous 7 days) that
  has one; the chip is hidden if none.
- [x] AC9: Given the quality chips Poor · Fair · Good · Very good, When I pick Good, Then `sleepQuality = 3` (scale 1–4,
  §Data DM-006-1); tapping the selected chip again clears it.

### S3 — As the patient without an ostomy, I want to record bowel function
- [x] AC10: Given the `bowel` module is enabled (default when `profile.ostomy = 'none'`), Then the Bowel section shows
  "Bowel movements today" stepper (unset by default, 0–30), "Stool type (most typical today)" picker and "Passed gas?"
  Yes / No (optional; tap the selected chip again to clear).
- [x] AC11: Given the Bristol picker sheet, Then it lists types 1–7 with plain descriptions (§B4), no "Not sure" (leave it
  unanswered instead); Given `bmCount = 0`, Then the stool-type field is hidden and any stored `bristolType` is cleared.
- [x] AC12: Given "Passed gas?" Yes / No / unanswered, Then `gasPassed` = true / false / absent; there is no "Not sure" option (D18).

### S4 — As the patient with an ostomy, I want to record ostomy output instead
- [x] AC13: Given the `ostomy` module is enabled (default when `profile.ostomy ≠ 'none'`), Then an "Ostomy output"
  section replaces Bowel with: "Bag emptied" stepper → `ostomyOutput.emptyings` (0–30), "Output" chips Watery · Thick
  liquid · Paste-like · Formed → `ostomyOutput.consistency` (`liquid | thick_liquid | paste | formed`), optional
  "Volume" in the user's fluid unit → `ostomyOutput.volumeMl` (stored ml, 0–5,000), and "Passed gas?" → `gasPassed`.
- [x] AC14: Given both modules are enabled in Settings (e.g. around a reversal), Then both sections are shown; given
  the profile's ostomy status changes, Then past rows are unchanged and only the sections shown change.
- [x] AC15: Given Volume entered as 10 fl oz, Then `volumeMl = 296` (round(10 × 29.5735)); displayed back as 10 fl oz.

### S5 — As the patient, I want to record weight, temperature and see my fluids
- [x] AC16: Given Weight, Then input is decimal with unit toggle kg | lb (default `settings.units.weight`), the last
  recorded weight is shown as `meta` "last: 68.2 kg" (never prefilled), and values outside 20–300 kg equivalent show
  "Check the value" and are not saved.
- [x] AC17: Given Temperature, Then input is decimal (0.1) with °C | °F (default `settings.units.temperature`); values
  outside 34–43 °C equivalent (93.2–109.4 °F) show "Check the value" and are not saved.
- [x] AC18: Given 5 fluid items today totalling 900 ml (spec 004 B11) and no override, Then Fluids shows "900 ml from 5
  drinks [Edit]" (in the user's fluid unit) and nothing fluid-related is stored.
- [x] AC19: Given I tap Edit and enter 1,200 ml, Then `fluidMlOverride = 1200`, the section shows "1,200 ml · edited
  (auto: 900 ml) [Reset to auto]", and Today's Fluids tile shows 1,200 ml; Reset removes `fluidMlOverride`.
- [x] AC20: Given an override exists and I later log another drink, Then the effective total stays the override and
  the "auto" figure updates.
- [x] AC21: Given the Notes field, Then up to 2,000 characters are saved to `notes`.

### S6 — As the patient, I want a light, calm note if a check-in value may be worth mentioning to my care team
- [x] AC22: Given today's check-in with temperature 38.3 °C (or 101.0 °F), When I tap Done (or leave the screen), Then
  `redflag.fever` (spec 005 catalogue) is evaluated: an Alert `kind: 'red_flag'`, `source: 'static'`,
  `relatedType: 'daily_health'`, `relatedId` = row id, `messageKey: 'redflag.fever.temperature'`, params `{value,
  unit}` as entered, `dedupKey: 'redflag.fever:<localDate>'` is created and the inline red-flag notice (spec 005 AC27) shows "Noted:
  temperature 38.3 °C. Consider mentioning it to your care team." on the screen I return to; at 37.9 °C (100.3 °F)
  nothing happens.
- [x] AC23: Given check-in pain = 8, When Done, Then `redflag.severe_pain` fires with `messageKey:
  'redflag.severe_pain.checkin'` ("Noted: pain at 8/10. Consider mentioning it to your care team."); at 7 it does not.
- [x] AC24: Given the bowel module and check-ins on 3 consecutive local dates D−2, D−1, D each with `bmCount = 0` and
  `gasPassed = false`, When I tap Done on D, Then `redflag.no_bm_gas` fires with params `{days: 3}` and `dedupKey:
  'redflag.no_bm_gas:<D−2>'` (first date of the run); Given any of the 3 dates has no check-in, `bmCount` absent or
  > 0, or `gasPassed` true/absent, Then it does not fire.
- [x] AC25: Given a run of 4 such days (D−3…D), Then no second Alert is created (same run start); Given the run breaks
  and a new run of 3 starts later, Then a new Alert is created.
- [x] AC26: Given the ostomy module and a check-in on D with `ostomyOutput.emptyings = 0` and `gasPassed = false`, When
  Done, Then `redflag.no_bm_gas` fires with `messageKey: 'redflag.no_output_gas'` and params `{days: 1}` (v1 default
  N_ostomy = 1, D17).
- [x] AC27: Given autosave of individual fields, Then no red-flag evaluation and no notice happen until Done / leaving
  the screen / the app being hidden (UX D-22); if the app is killed first, the next `app.started` reconcile evaluates
  rows for today and yesterday and creates any Alert, which then appears as the unread compact notice at the top of
  Today (spec 005 AC29).
- [x] AC28: Given a past check-in older than 2 days is edited to qualifying values, Then no red flag is evaluated
  (recency guard `localDate ≥ today − 2`, spec 005 B6); Given a qualifying edit to yesterday, Then it is evaluated.
- [x] AC29: Given a fever Alert already exists for that day (e.g. from a Fever symptom), When a high temperature is
  saved the same day, Then no new Alert is created (shared dedupKey); the notice reshows only if that Alert is unread.

### S7 — As the patient, I want to fill in or fix past days, never future ones
- [x] AC30: Given `/journal/:date` → check-in, or Journal day "Add entry for this day" → Check-in, Then
  `/log/checkin/<date>` opens for that date with the same form and the date in the header.
- [x] AC31: Given a date after today (local), or an invalid date string, Then the route redirects to today's check-in
  and no row is created.
- [x] AC32: Given today's form is open across midnight, Then it keeps editing the date in its route (the row for the
  previous date), and the header still shows that date.
- [x] AC33: Given a day with no check-in, Then Journal shows no check-in marker for it and no copy anywhere mentions a
  missed day.

## Data
Field definitions: `docs/platform/DATA_MODEL.md` §3.9 (DailyHealth), §3.2 (Settings units, modules), §3.12 (Alert).

### Entities touched
`DailyHealth` (`dailyHealth`), `Alert` (red flags), `Meal` (read, fluid auto-sum via spec 004), `Settings` (read units,
modules), `PatientProfile` (read ostomy), `drafts` not used (the form autosaves to the entity directly).

### Field mapping (UI → DailyHealth)
| UI | Field | Values / validation |
|---|---|---|
| Overall, Energy, Pain, Mood, Appetite | `overall`, `energy`, `pain`, `mood`, `appetite` | `Score10`, optional |
| Sleep hours | `sleepHours` | 0–24, multiple of 0.25 |
| Sleep quality | `sleepQuality` | **1–4** (DM-006-1) |
| Bowel movements today | `bmCount` | int 0–30 |
| Stool type | `bristolType` | int 1–7; must be absent when `bmCount = 0` |
| Passed gas? | `gasPassed` | boolean; absent = not answered |
| Bag emptied | `ostomyOutput.emptyings` | int 0–30 |
| Output | `ostomyOutput.consistency` | `liquid \| thick_liquid \| paste \| formed` (labels Watery, Thick liquid, Paste-like, Formed) |
| Volume | `ostomyOutput.volumeMl` | int 0–5,000 (entered in display fluid unit) |
| Weight | `weight {value, unit}` | 20–300 kg equivalent, 1 decimal |
| Temperature | `temperature {value, unit}` | 34–43 °C equivalent, 1 decimal; stored as entered (unit preserved) |
| Fluids → Edit | `fluidMlOverride` | int 0–10,000 ml |
| Notes | `notes` | ≤ 2,000 |

**Ostomy output gap (UX D-6) — resolution:** keep DATA_MODEL's existing structure `ostomyOutput { emptyings?,
volumeMl?, consistency? }` (data model wins); UX names map to it (`bagEmptiedCount` → `emptyings`, `watery` →
`liquid`, `thick` → `thick_liquid`). Gas uses the shared `gasPassed`. `ostomyOutput` is omitted entirely when all
three sub-fields are absent. No new fields.

### DATA_MODEL change required
| # | Change | Why |
|---|---|---|
| DM-006-1 | `DailyHealth.sleepQuality`: `Score10` → **int 1–4** (1 Poor, 2 Fair, 3 Good, 4 Very good) | UX 4-chip scale; DATA_MODEL marks it "[spec 006] may change scale". Pre-release → no migration; metric `checkin.sleepQuality` (spec 009) must use 1–4. |
| DM-006-2 | Schema refinement: `bristolType` absent when `bmCount === 0`; at least one field other than common fields and `localDate` present (`notes` alone counts) | consistency + "≥ 1 present" rule made explicit |
| DM-006-3 | Infra `meta` key `lastCheckInEvalAt: Instant` (not exported) | reconcile bookkeeping for AC27 |

### Indexes
None new; `dailyHealth.localDate` (one live row per date, repository upsert) and `meals.localDate` for the fluid sum.

### Export / import impact
- JSON: `dailyHealth` rows as stored (temperature/weight with their units).
- CSV `daily_health.csv`: one row per live date with each field, `sleep_quality` + label, `bristol_type`,
  `gas_passed`, `ostomy_emptyings`, `ostomy_consistency` + label, `ostomy_volume_ml`, `weight_value`, `weight_unit`,
  `weight_kg` (derived), `temperature_value`, `temperature_unit`, `temperature_c` (derived), `fluid_ml_auto`
  (derived), `fluid_ml_override`, `fluid_ml_effective` (derived), `meals_count` (derived).
- Import merge uses natural key `localDate` (spec 007).
- Golden v1 fixture includes: a bowel row, an ostomy row, a row with fluid override, a row with only notes.

## Behavior & rules

**B1 — Upsert & autosave.** `DailyHealthService.patch(localDate, partial)` debounced 500 ms per form: find live row by
`localDate` (or a soft-deleted one to revive) → merge → validate → if no measure remains, soft-delete → else put.
`tz` = zone at creation. Each patch writes a change-log row (base repository) but emits **no** event.

**B2 — Finish.** `DailyHealthService.finish(localDate)` runs on Done, route leave, or `visibilitychange → hidden`:
evaluates check-in red flags (B5) synchronously, stores Alerts, emits `dailyHealth.saved {id, localDate}` (goals
re-evaluate, ARCHITECTURE §7), and returns `{ redFlags, showNotice }` for the inline notice. Idempotent (dedup keys).

**B3 — "Today".** `todayLocalDate = localDate(clock.now(), clock.tz())`. Future dates refused (AC31). There is no
lower bound on past dates.

**B4 — Bristol descriptions** (reference content, `domain/reference/bristol.ts`, plain language): 1 "Separate hard
lumps" · 2 "Lumpy and sausage-shaped" · 3 "Sausage-shaped with cracks" · 4 "Smooth, soft, sausage-shaped" · 5 "Soft
blobs with clear edges" · 6 "Mushy, fluffy pieces" · 7 "Watery, no solid pieces".

**B5 — Check-in red flags** (catalogue and wording: spec 005 B6/B7; **final v1 defaults, Q1 resolved 2026-10-24
(D17)**; values in `RED_FLAG_THRESHOLDS` so they can be tuned later):
| ruleId | Condition evaluated for date D | messageKey | dedupKey |
|---|---|---|---|
| `redflag.fever` | `toCelsius(temperature) ≥ 38.0` | `redflag.fever.temperature` | `redflag.fever:<D>` |
| `redflag.severe_pain` | `pain ≥ 8` | `redflag.severe_pain.checkin` | `redflag.severe_pain:<D>` |
| `redflag.no_bm_gas` (bowel) | for all d ∈ [D−N+1, D], N = 3: a live row exists with `bmCount === 0` and `gasPassed === false` | `redflag.no_bm_gas` | `redflag.no_bm_gas:<first date of the maximal run containing D>` |
| `redflag.no_bm_gas` (ostomy) | same with N = 1 and `ostomyOutput.emptyings === 0` and `gasPassed === false` | `redflag.no_output_gas` | same pattern |
- Absence is never evidence: missing rows or missing fields never satisfy a condition.
- The module used is the one enabled now; if both are enabled, either condition can fire.
- Recency guard: only `D ≥ today − 2`. For the run rule, editing date d re-evaluates runs ending in [d, d+N−1] ∩
  [today−2, today].
- Messages (final v1, D17): `redflag.severe_pain.checkin` "Noted: pain at {severity}/10. Consider mentioning it to
  your care team."; `redflag.no_bm_gas` "Noted: no bowel movement or gas for {days} days. Consider mentioning it to
  your care team."; `redflag.no_output_gas` "Noted: no ostomy output or gas today. Consider mentioning it to your care
  team.". Contacts appear on the alert detail only (spec 005 AC28).
- Edits never delete an existing red-flag Alert (spec 005 B6); deleting the row soft-deletes its Alerts.

**B6 — Fluids.** Auto = `fluidAutoMl(localDate)` (spec 004 B11), shown with "from N drinks"; effective =
`fluidMlOverride ?? auto` (DATA_MODEL §3.9). Override input in the display unit, stored as integer ml; displayed
rounded to 10 ml / 0.5 fl oz. Items flagged `notCounted` are listed under the total: "1 item not counted (no volume)".

**B7 — Units.** Weight/temperature stored with the unit as entered; conversions only in `domain/units/convert.ts`
(`toKg`, `toCelsius`). Display uses the entered unit on the form; trends/CSV derive canonical columns.

**B8 — "Same as last".** Most recent row with `localDate < D` and `localDate ≥ D − 7` having `sleepHours`.

**B9 — Edge cases.** DST: day membership by `localDate` only. Travel: the route date is authoritative; `tz` stays the
creation zone. Offline: fully works. Two tabs editing the same date: last write wins per field-merge at patch time
(single user; acceptable). Profile without ostomy info (setup skipped) → bowel module default.

## UX notes
Authoritative: `docs/ux/000-app-ui.md` §5 F7, §6.2 (Today check-in card), §6.3 (Quick-add tile), §6.7 (check-in
screen), §6.6 (care prompt), §7 (global states), §11 D-6, D-9, D-22. Route: `/log/checkin/:date` (ISO date only).
Deltas from the UX doc: BM stepper starts **unset** (wireframe shows "1"; anchoring rule); stool type labeled "most
typical today"; ostomy labels map to DATA_MODEL codes; Fluids shows "not counted" items; both bowel and ostomy
sections may show when both modules are on.

## Safety & privacy
- Red flags are static, light, dismissible non-modal notices, no call button, never AI (spec 005, D10, D17);
  thresholds are final v1 defaults (Q1 resolved) and do not block release.
- Weight is shown neutrally (no praise, no targets, UX §9 rule 10); no red for any value; no missed-day language.
- Check-in data never leaves the device (not part of `StageCheckInput`). Route contains only the ISO date.

## Technical Design
Baseline: ARCHITECTURE §5 (module registry: `bowel`/`ostomy` defaults, check-in section contributions), §6.2/§6.3,
§7 (events, reconcile), §10 (red flags), §12 (dates); ADR-0002, 0005, 0008, 0010.

**Domain (pure)**
| Module | Exports |
|---|---|
| `domain/schemas/daily-health.ts` | `DailyHealthSchema` (DM-006 changes) |
| `domain/reference/bristol.ts`, `ostomy.ts` | descriptions, consistency codes |
| `domain/units/convert.ts` | `toKg`, `toCelsius`, `fromMl/ toMl` for fluid display |
| `domain/alerts/red-flag-rules.ts` | `evaluateCheckInRedFlags({ rows, date, today, modules }): RedFlagHit[]` (B5) |
| `domain/aggregates/daily-aggregates.ts` | `effectiveFluidMl(auto, row)` |

**Repository**: `DailyHealthRepository` — `getByLocalDate(d, {includeDeleted})`, `listBetween(fromDate, toDate)`,
`upsertByLocalDate(row)` (enforces one live row per date, revives tombstone).

**Application**
```ts
// illustrative
interface DailyHealthService {
  patch(date: LocalDate, partial: DailyHealthPatch): Promise<DailyHealth | undefined>;   // no event
  finish(date: LocalDate): Promise<{ redFlags: Alert[]; showNotice: boolean }>;          // red flags + dailyHealth.saved
  delete(date: LocalDate): Promise<void>; restore(date: LocalDate): Promise<void>;
}
```
`reconcile.ts` (ADR-0010): on `app.started` and `day.rolledOver`, call `finish` logic in evaluate-only mode for today
and yesterday rows changed since `meta.lastCheckInEvalAt` (infra meta key; no immediate notice — unread Alerts show on
Today).

**Module registry contributions**: `daily-health` (required) contributes the route, Today card, Quick-add tile and the
check-in shell; sections come from `checkInSections` in order: Feelings (core) · Sleep (core) · Bowel (`bowel`
module) · Ostomy (`ostomy` module) · Body (core) · Fluids (core, reads `meals`) · Notes (core). Disabling a module
hides its section only; data stays and is exported.

**Features**: `features/daily-health` (CheckInForm, SectionSummary, FluidOverride, `useCheckIn(date)` with debounced
patch), `features/ostomy` (OstomySection), bowel section in `features/daily-health/sections/bowel`.

**Events**: emits `dailyHealth.saved` only from `finish`. Consumers: goals (009), time-based red flags (handled inside
`finish` + reconcile).

## Test plan
| ID | Level | Case | ACs |
|---|---|---|---|
| T1 | RTL | route/today resolution with fixed clock & tz; header copy | AC1 |
| T2 | E2E (390×844) | Today card → 5 scales → Done = 6 taps; row stored | AC2 |
| T3 | Service + RTL | debounced autosave creates/updates row; reload keeps data | AC3 |
| T4 | RTL (a11y) | scales unset, anchors, Clear → undefined | AC4 |
| T5 | Repo | clear all → soft delete; revive same id; one live row per date invariant | AC5 |
| T6 | RTL | Today compact card, Quick-add "Done ✓" | AC6 |
| T7 | RTL | collapsed summaries | AC7 |
| T8 | Unit + RTL | sleep stepper, 0.25 typed, "Same as last" lookup window | AC8 |
| T9 | RTL | sleep quality 1–4 mapping, toggle clear | AC9 |
| T10 | RTL | bowel section by module default | AC10 |
| T11 | RTL + unit | Bristol sheet (no Not sure), bmCount 0 clears Bristol (schema refinement) | AC11 |
| T12 | Unit | gas tri-state mapping | AC12 |
| T13 | RTL | ostomy section fields → `ostomyOutput` codes | AC13 |
| T14 | RTL + service | both modules; profile change leaves rows untouched | AC14 |
| T15 | Unit | fl oz ↔ ml volume conversion and rounding | AC15 |
| T16 | RTL + unit | weight validation & last-value hint, unit default | AC16 |
| T17 | RTL + unit | temperature validation both units | AC17 |
| T18 | Unit + RTL | auto fluids from spec-004 fixture; nothing stored | AC18 |
| T19 | Service + RTL | override set/reset; Today tile uses effective | AC19 |
| T20 | Service | later drink with override present | AC20 |
| T21 | RTL | notes limit | AC21 |
| T22 | Unit + service | fever threshold 37.9/38.0 °C and 100.3/100.4 °F; alert fields; inline notice (non-modal) on Done | AC22 |
| T23 | Unit | pain 7/8 | AC23 |
| T24 | Unit | no-BM/gas run: 3 days fires; gaps, absent fields, gas true/absent don't; DST week fixture | AC24 |
| T25 | Unit | run of 4 → one alert; new run → new alert (dedup by run start) | AC25 |
| T26 | Unit | ostomy N=1 rule | AC26 |
| T27 | Service | patch doesn't evaluate/emit; finish does; reconcile on app.started creates alert shown as unread notice on Today | AC27 |
| T28 | Unit | recency guard today−2 boundary | AC28 |
| T29 | Service | shared fever dedup with spec-005 symptom alert | AC29 |
| T30 | E2E | past-day check-in from Journal | AC30 |
| T31 | RTL | future/invalid date redirect, no row | AC31 |
| T32 | Service (fake clock) | midnight crossing keeps route date | AC32 |
| T33 | RTL | Journal day without check-in; copy scan for "missed" | AC33 |
| T34 | Export | golden fixture rows round-trip; CSV derived columns | Export impact |
| T35 | E2E offline | complete check-in offline | Safety |

## Open questions
| # | Question | Owner | Resolution |
|---|---|---|---|
| Q1 (grill) | Thresholds: temperature, days without BM/gas | User | **Resolved 2026-10-24 (D17):** ≥ 38.0 °C / 100.4 °F; bowel N = 3 consecutive check-in days with 0 BM and no gas; ostomy N = 1 day with 0 emptyings and no gas — adopted as v1 defaults; light notice; not a release blocker. |
| Q-006-1 | Should "no BM" alone (with gas) for N days also prompt (constipation), or only no BM **and** no gas? | User + care team | Proposed: both required |
| Q-006-2 | High ileostomy output (e.g. volume > 1,500 ml/day or ≥ N emptyings) is a known dehydration concern but not in D10. Add as a red flag? | User + care team | Proposed: not in v1 |
| Q-006-3 | Sleep quality 1–4 (Poor–Very good) replaces 0–10 — confirm. | User | Proposed: 1–4 |
| Q-006-4 | "Passed gas?" Not sure vs not answered | User | **Resolved 2026-10-24 (D18):** no "Not sure" option; unanswered = absent |
| Q-006-5 | UX wireframe shows BM stepper at "1"; spec starts unset (anchoring). Confirm. | UX | Proposed: unset |
