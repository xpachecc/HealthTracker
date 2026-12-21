# Plan — 006 Daily check-in (scales, sleep, bowel/ostomy, body, fluids)
Spec: docs/specs/006-daily-checkin.md · Branch: feat/006-daily-checkin · Release: v1 · Estimate: 5 sessions · Status: In review
Depends on: plans/specs 001 (scaffold, ScalePicker, registry `checkInSections`, reconcile, lifecycle events), 002 (profile ostomy → `bowel`/`ostomy` module defaults, module overrides, care team), 004 (`fluidAutoMl`, `itemFluidMl`/`notCounted`, Today Fluids tile, `mealsCount`), 005 (`RED_FLAG_THRESHOLDS`, red-flag helpers/messages, `AlertsRepository.findLiveByDedupKey`, `RedFlagNotice`, Today compact notice)

## Approach
Finalize `DailyHealthSchema` (DM-006-1 sleep quality 1–4, DM-006-2 refinements; pre-release, no migration) and the
Bristol/ostomy reference content, then pure domain functions: unit conversions and range checks, the check-in red-flag
evaluator (fever, check-in pain, no-BM/gas runs with run-start dedup, ostomy N = 1, recency guard), effective fluids and
"Same as last". `DailyHealthRepository` enforces one live row per `localDate` with tombstone revival;
`DailyHealthService.patch` autosaves (no event, no red flags) and `finish` evaluates red flags and emits
`dailyHealth.saved`, with a reconcile job covering app kills. UI is a registry-driven section shell (Feelings, Sleep,
Bowel, Ostomy, Body, Fluids, Notes) with a debounced `useCheckIn(date)` hook, then Today/Quick-add/Journal
contributions and the shared red-flag notice. E2E, golden fixture rows and docs finish. A1 and E1 (export shape) and
B2 (red-flag logic) are high-risk.

## Progress
| Phase | Tasks | Done |
|---|---|---|
| A — Schema & reference content | 2 | 2 |
| B — Pure domain logic | 3 | 3 |
| C — Repository, service & reconcile | 5 | 5 |
| D — Check-in hooks & UI | 6 | 6 |
| E — Fixtures, E2E & docs | 3 | 3 |

## Phase A — Schema & reference content
Goal: `DailyHealth` shape is final for v1 · Exit criteria: schema unit tests green (T11 schema part, ranges, ≥ 1 measure); factory builds bowel, ostomy, override and notes-only rows.
- [x] 006-A1 — DailyHealthSchema with DM-006 changes (high-risk: export format)
  - Files: `src/domain/schemas/daily-health.ts`, `src/test/factories/daily-health.ts`, `src/application/ports/meta-keys.ts` (`lastCheckInEvalAt`)
  - Do: DATA_MODEL §3.9 field mapping: `Score10` scales; `sleepHours` 0–24 multiple of 0.25; `sleepQuality` int 1–4 (DM-006-1); `bmCount` 0–30; `bristolType` 1–7 and absent when `bmCount === 0` (DM-006-2); `gasPassed?`; `ostomyOutput {emptyings 0–30, consistency liquid|thick_liquid|paste|formed, volumeMl 0–5,000}` omitted when empty; `weight {value, unit}` 20–300 kg equivalent, 1 decimal; `temperature {value, unit}` 34–43 °C equivalent; `fluidMlOverride` int 0–10,000; `notes` ≤ 2,000; refinement "≥ 1 measure besides common fields and `localDate`" (notes alone counts). DM-006-3 `meta.lastCheckInEvalAt` typed infra key (not exported).
  - Tests: unit — each range edge, Bristol with `bmCount = 0` rejected, empty row rejected, notes-only accepted, ostomy codes.
  - Satisfies: AC5, AC9, AC11, AC13, AC16, AC17, AC21
  - Note: mechanical choices — `DailyHealthObjectSchema` (for `.pick()`) + `DailyHealthSchema` (with refinements); stable issue codes in `DAILY_HEALTH_ISSUES`; limits in `DAILY_HEALTH_LIMITS`; `DAILY_HEALTH_MEASURE_KEYS` + `hasAnyMeasure()` express the "≥ 1 measure" rule (reused by C2). The ostomy consistency enum (`OSTOMY_CONSISTENCY_CODES`, `OstomyConsistency`) is declared in the schema file because the schema needs it here; A2's `reference/ostomy.ts` builds on it. Weight/temperature ranges are checked in kg/°C equivalents, so `toKg` and `toCelsius` were added to `domain/units/convert.ts` now (conversions live only there); B1 adds their dedicated unit tests and the remaining conversions. Float edges (93.2 °F, 661.3 lb) use a 1e-9 tolerance. `lastCheckInEvalAt` (Instant string) is typed as `CheckInMetaValues` in `repositories/types.ts` and joined into `MetaValueMap`, because the `MetaStore` contract lives there and the ESLint boundary forbids `repositories/` importing `application/`; `src/application/ports/meta-keys.ts` is the application-facing module that re-exports the meta types and the `LAST_CHECKIN_EVAL_AT` key. The factory exposes `buildDailyHealth` (5 scales), `buildBowelDailyHealth`, `buildOstomyDailyHealth`, `buildOverrideDailyHealth`, `buildNotesOnlyDailyHealth`. No Dexie version bump (no index change; all golden exports have `dailyHealth: []`).
- [x] 006-A2 — Bristol and ostomy reference content
  - Files: `src/domain/reference/bristol.ts`, `src/domain/reference/ostomy.ts`, `src/features/daily-health/strings.ts`, `src/features/ostomy/strings.ts` (+ test)
  - Do: Bristol 1–7 plain descriptions exactly as B4; consistency codes with labels Watery · Thick liquid · Paste-like · Formed; sleep quality labels Poor · Fair · Good · Very good; scale anchors.
  - Tests: unit — snapshot of codes/labels; no "Not sure" entries.
  - Satisfies: AC11, AC13
  - Note: mechanical choices — per ADR-0013 (codes in `domain/reference/`, text in the feature's `strings.ts`, as `diet-stages.ts`/`symptoms.ts` do), `bristol.ts` holds `BRISTOL_TYPES` 1–7 + `isBristolType`, and the B4 descriptions live in `dailyHealthStrings.bristol` keyed by type; `ostomy.ts` gives the chip order `OSTOMY_CONSISTENCY_CHIPS` over the schema's `OstomyConsistency` codes (A1) and documents the UX→code mapping; labels in `ostomyStrings.consistency`. Sleep quality labels are `dailyHealthStrings.sleepQuality` (1–4). Anchors use the existing `ScalePicker` anchor format (`0 = Very low` / `10 = Very good`; pain `0 = No pain` / `10 = Worst imaginable`, as in UX §3.5 and the 001 ScalePicker). Tests sit beside the strings (`features/daily-health/strings.test.ts`, `features/ostomy/strings.test.ts`) because domain tests may not import features. `npm run lint:copy` passes.

## Phase B — Pure domain logic
Goal: conversions, red-flag evaluation and fluid/sleep helpers are pure and tested · Exit criteria: unit tests T8 (unit), T11 (unit), T12, T15–T18 (unit), T22–T26, T28 green; DST-week fixture passes.
- [x] 006-B1 — Units, range validation and field mappers
  - Files: `src/domain/units/convert.ts` (extend: `toKg`, `toCelsius`, `mlToFlOz`/`flOzToMl` with integer ml rounding), `src/domain/daily-health/field-rules.ts` (+ tests)
  - Do: `isWeightInRange`, `isTemperatureInRange` (both units), sleep step check (0.25), `gasTriState(yes|no|unset)` → true/false/absent, `clearBristolWhenNoBm(patch)`, volume entry 10 fl oz → 296 ml and back to 10 fl oz.
  - Tests: unit T15, T16/T17 unit parts (20/300 kg and lb equivalents; 34/43 °C and 93.2/109.4 °F), T12, T11 unit part.
  - Satisfies: AC8, AC11, AC12, AC15, AC16, AC17
  - Note: mechanical choices — `toKg`/`toCelsius` already landed in A1; B1 adds `flOzToMl` (integer ml) and `mlToFlOz` (rounded to 0.1 fl oz, the entry precision, so every 0.1-step entry round-trips — tested up to the 5,000 ml cap) and names the 29.5735 constant once. `field-rules.ts` exports `isWeightInRange`, `isTemperatureInRange` (1e-9 edge tolerance; a test asserts they agree with the schema at every 0.1 step around the edges), `isValidSleepHours`, `gasTriState` + inverse `gasChoiceOf`, `clearBristolWhenNoBm` (returns a copy with explicit `bristolType: undefined` when `bmCount === 0`, so a patch merge clears the stored value), and `volumeToMl`/`volumeFromMl` for the ostomy Volume in the user's fluid display unit.
- [x] 006-B2 — Check-in red-flag evaluator and messages (high-risk: safety logic/copy)
  - Files: `src/domain/alerts/red-flag-rules.ts` (`evaluateCheckInRedFlags`), `src/domain/alerts/messages.ts` (+ tests)
  - Do: `evaluateCheckInRedFlags({rows, date, today, modules})` per B5: fever `toCelsius(temperature) ≥ 38.0` (`redflag.fever.temperature`, params `{value, unit}` as entered), pain ≥ 8 (`redflag.severe_pain.checkin`, `{severity}`), bowel run N = 3 consecutive live rows with `bmCount === 0` and `gasPassed === false` (`redflag.no_bm_gas`, `{days}`, dedupKey on first date of the maximal run), ostomy N = 1 with `emptyings === 0` and `gasPassed === false` (`redflag.no_output_gas`); absence never counts; either module's rule may fire when both are on; recency guard `D ≥ today − 2`; `datesToReevaluate(editedDate)` = runs ending in [d, d+N−1] ∩ [today−2, today]; `relatedType: 'daily_health'`. Add the three new templates exactly as B5 and `redflag.fever.temperature` from 005 B7.
  - Tests: unit T22 (37.9/38.0 °C, 100.3/100.4 °F, fields), T23 (7/8), T24 (3-day run fires; gaps, absent fields, gas true/absent don't; DST week), T25 (run of 4 → same dedupKey; new run → new key), T26, T28 (today−2 boundary); banned-word scan of new templates.
  - Satisfies: AC22, AC23, AC24, AC25, AC26, AC28
  - Note: mechanical choices — `evaluateCheckInRedFlags` reuses 005's `redFlagDedupKey`, `RED_FLAG_THRESHOLDS`, `sortRedFlagHits` and `RedFlagHit` (rule ids unchanged; `RED_FLAG_MESSAGE_KEYS` gains `redflag.fever.temperature`, `redflag.severe_pain.checkin`, `redflag.no_bm_gas`, `redflag.no_output_gas`, so the exhaustive templates carry all four). Fever is compared in the stored unit (≥ `feverC` 38.0 for °C, ≥ `feverF` 100.4 for °F, per the 005 impact note); for 0.1-step values this equals `toCelsius(t) ≥ 38.0` and avoids float error. Fever params are `{value: value.toFixed(1), unit: 'c'|'f'}` (the stored unit code; the template renders °C/°F), so 38.3 °C → "Noted: temperature 38.3 °C. …" and 101 °F → "101.0 °F". `days` = the length of the qualifying run from its first date through D (3 for AC24; 1 for AC26; 4 when a run of 4 is first evaluated on its 4th day — same dedupKey, so no second Alert). The ostomy rule uses the same run-start key pattern; when both modules are on and both runs start on the same date, one hit per dedupKey is returned (bowel first). `datesToReevaluate(editedDate, today, modules)` uses N = 3 when the bowel module is on, else 1, never returns dates after today, and returns ascending dates. `isRecentCheckInDate` and `CHECKIN_RECENT_DAYS = 2` implement the guard. `RedFlagProvider` is not extended here (not in this task's files); C3 builds Alerts with `redFlagAlertFields(RedFlagRules, hit)` as before. Tests: `red-flag-rules.checkin.test.ts` (T22–T26, T28, DST fall-back and spring-forward weeks, `datesToReevaluate`) and `messages.test.ts` (exact wording of the four new templates; banned-word scan now covers all eight keys).
- [x] 006-B3 — Effective fluids, "Same as last", date resolution
  - Files: `src/domain/aggregates/daily-aggregates.ts` (`effectiveFluidMl`), `src/domain/daily-health/same-as-last.ts`, `src/domain/dates/checkin-date.ts` (+ tests)
  - Do: `effectiveFluidMl(auto, row) = row?.fluidMlOverride ?? auto`; `sameAsLastSleep(rows, D)` = most recent `localDate` in [D−7, D) with `sleepHours`; `resolveCheckInDate(param, clock)` → valid past/today ISO date or redirect to today (future or invalid).
  - Tests: unit T8 lookup window, T18/T19 unit parts (auto from spec-004 fixture; override wins; auto still reported), T31 unit part (future, invalid, today, far past).
  - Satisfies: AC8, AC18, AC19, AC20, AC31
  - Note: mechanical choices — `effectiveFluidMl(auto, row)` also ignores a soft-deleted check-in (same rule `buildDailyAggregate` already applied), and `buildDailyAggregate` now uses it. `sameAsLastSleep` returns `{localDate, sleepHours}` or undefined (live rows only; 0 h counts). `resolveCheckInDate(param, clock)` returns `{date, redirect}`; it takes a structural `TodaySource` (`now()`, `tz()`) because `domain/` may not import the application `Clock` port. The 900 ml / 5-drink fixture is built in `daily-aggregates.test.ts` with the spec 004 B11 rules (cup, ml, tbsp, `percentEaten`, `mlPerUnit`).

## Phase C — Repository, service & reconcile
Goal: one live row per date, autosave without events, finish with red flags, durable evaluation after app kill · Exit criteria: integration/service tests T3, T5, T14, T19, T20, T22, T27, T29, T32 (service parts) pass with fixed Clock; `dailyHealth.saved` emitted only from `finish`, after commit.
- [x] 006-C1 — DailyHealthRepository (high-risk: one-per-day invariant)
  - Files: `src/repositories/dexie/daily-health-repository.ts`, `src/repositories/types.ts` (+ test)
  - Do: `getByLocalDate(d, {includeDeleted})`, `listBetween(fromDate, toDate)`, `upsertByLocalDate(row)` enforcing one live row per date and reviving the tombstone (same `id`, `deletedAt` removed); base repository metadata + change log.
  - Tests: integration T5 (clear → soft delete; revive same id; one live row per date invariant under concurrent upserts).
  - Satisfies: AC3, AC5
  - Note: mechanical choices — `DexieDailyHealthRepository` (interface `DailyHealthRepository` in `repositories/types.ts`). `upsertByLocalDate` reads the date's rows and writes inside one rw transaction (IndexedDB serializes overlapping rw transactions on the store, so concurrent upserts with different ids end in one row — tested with 5 parallel upserts); the target is the live row, else the most recently updated tombstone; the target's `id`, `createdAt` and creation `tz` are kept; a revival writes one change row `op: 'put'` (the whole row state, `deletedAt` removed) rather than `restore` + `put`. `getByLocalDate(d, {includeDeleted})` returns the live row, else that tombstone. `listBetween` is inclusive on `localDate`, oldest first. Wiring into `AppServices` happens with the service (C2).
- [x] 006-C2 — DailyHealthService.patch, delete, restore
  - Files: `src/application/daily-health/daily-health-service.ts` (+ test)
  - Do: `patch(date, partial)`: find live or tombstone row → merge (field-level, `undefined` clears) → apply `clearBristolWhenNoBm` → validate → no measure left → soft-delete, else put; `tz` = zone at creation; change row per patch; **no event, no red flags**. `fluidMlOverride` set/remove. `delete/restore(date)` soft-delete/restore the row and its Alerts in one tx.
  - Tests: service T3 (create on first value, update, reload keeps data), T19 service part (override set/reset), T20 (later drink with override present), T14 service part (profile ostomy change leaves rows untouched), notes 2,000 limit, delete/restore cascade.
  - Satisfies: AC3, AC5, AC14, AC19, AC20, AC21
  - Note: mechanical choices — the service is wired in `app/services.ts` (`repos.dailyHealth`, `services.dailyHealth`; `services.test.ts` key lists updated). Deps include `reactions`/`customSymptoms` (read) and `modules.isEnabled` for re-homing. `patch` rejects a future date (`FutureCheckInDateError`, B3) and an invalid one; blank `notes` and an `ostomyOutput` with no sub-field count as cleared. A tombstone is revived from the patch alone (its stale values are not merged back). Following the DATA_MODEL cascade rule ("Alerts follow their related entry's soft delete/restore"), an emptying patch soft-deletes the row's Alerts with it and a revival restores the Alerts carrying the tombstone's `deletedAt`. As the coordinator directed (spec 005 B6: "006 applies the same rule to its check-in entries"), a red-flag Alert of a removed check-in first tries to move to another live entry of its `dedupKey` day — that day's reactions (reaction rules as of their own time), then that day's check-in if it is not the leaving row (check-in rules with no recency guard) — keeping id, status, `readAt` and message; restore skips a red-flag Alert whose `dedupKey` already has a live Alert. `restore(date)` does nothing when the date already has a live row. No `dailyHealth.*` event is emitted by patch/delete/restore (the event union has only `dailyHealth.saved`, emitted by `finish`). Not done here (not in this task's files): the reverse direction — `ReactionService.rehome` does not yet consider the day's check-in as a candidate.
- [x] 006-C3 — DailyHealthService.finish (red flags + event)
  - Files: `src/application/daily-health/daily-health-service.ts`, `src/application/alerts/red-flag-writer.ts` (shared dedup/put with 005) (+ test)
  - Do: Load rows for the evaluation window and enabled modules → `evaluateCheckInRedFlags` for `datesToReevaluate` → dedup via `findLiveByDedupKey` (shared with reaction fever/pain alerts) → put new Alerts → commit → emit `dailyHealth.saved {id, localDate}` → return `{redFlags, showNotice}` (any created or matching existing unread). Idempotent; edits never delete existing red-flag Alerts; update `meta.lastCheckInEvalAt`.
  - Tests: service T22 service part (alert fields), T29 (fever symptom alert from 005 blocks a second; notice reshows only if unread), T27 part (patch emits nothing; finish emits once after commit), run dedup T25 via service.
  - Satisfies: AC22, AC23, AC24, AC25, AC26, AC29
  - Note: mechanical choices — `red-flag-writer.ts` exports `writeRedFlagHits({alerts, ids}, hits)` (dedup via `findLiveByDedupKey`, put new Alerts from the static provider, return created + unread existing); `ReactionService.applyHits` now delegates to it (no behaviour change; 005 tests green). `finish` runs one transaction over dailyHealth, alerts, reactions, customSymptoms, meta, changes: loads every check-in row up to today (one per day, so small; a run may start anywhere), evaluates each date of `datesToReevaluate(date)` (hits de-duplicated by key), writes hits, sets `meta.lastCheckInEvalAt` = now, commits, then emits `dailyHealth.saved` once; a date with no live row evaluates nothing, sets nothing and emits nothing. `DailyHealthService` gains the `meta` dep. Per spec 005 B6 ("an edit means it no longer meets the rule"), `finish` also re-checks this row's own red-flag Alerts: one whose rule no longer holds for the row moves to another qualifying entry of its day, else it is kept unchanged — never deleted. The evaluation is split into `evaluateDate` (no event) for reuse by C4. The `uow.run` callback must be an `async` function so Dexie keeps the transaction zone across native `await` (a plain arrow returning the promise caused `PrematureCommitError`).
- [x] 006-C4 — Check-in red-flag reconcile job
  - Files: `src/application/daily-health/checkin-reconcile.ts`, `src/app/modules.ts` (register job for `daily-health` on `app.started`, `day.rolledOver`) (+ test)
  - Do: Evaluate-only `finish` logic (no event spam, no immediate notice) for today and yesterday rows changed since `meta.lastCheckInEvalAt`; created Alerts surface as the unread compact notice on Today (005).
  - Tests: service T27 (app killed after patch → `app.started` creates the Alert; unread notice query returns it), idempotent second run.
  - Satisfies: AC27
  - Note: window per the user-accepted master spec-gap default ("extend reconcile to 2 days"): rows with `localDate` in [today − 2, today] (the red-flag recency window) whose `updatedAt` is after `meta.lastCheckInEvalAt` (all of them when it is unset), oldest first, each through `DailyHealthService.evaluateOnly(date)` (the `finish` evaluation in one transaction, no event, no notice result). Mechanical: the job (`daily-health.checkInRedFlags`, module `daily-health`, triggers `app.started` and `day.rolledOver`) is registered in `src/app/services.ts` beside `diet.repairHistory` and `meals.ensureSeeds`, not in `app/modules.ts`, because `ModuleDefinition` has no reconcile-job contribution and the job needs the service (same choice as 004-D2); `services.ts` now builds `dailyHealthService` before the return. Also added the T32 service part (Phase C exit criteria) to `daily-health-service.test.ts`: after midnight, patch/finish for the previous date keep editing that date's row.
  - Note: review 006 SF-1 fix (2026-11-03): the job now evaluates every live row of [today − 2, today] on each run instead of only rows changed since the single `meta.lastCheckInEvalAt` watermark (which could skip a date whose finish never ran once another date was finished). At most 3 rows; dedup keeps it idempotent; `lastCheckInEvalAt` remains as bookkeeping.
- [x] 006-C5 — Fever alert re-homes from a deleted Fever reaction to a qualifying same-day check-in (follow-up, user decision 2026-10-27)
  - Files: `src/application/reactions/reaction-service.ts`, `src/application/daily-health/checkin-hits.ts`, `src/application/daily-health/daily-health-service.ts`, `src/app/services.ts` (+ test)
  - Do: Spec 005 B6 re-homing in the reverse direction: when a reaction leaves its day (delete, removed by a group edit) or an edit means it no longer meets its rule, the day's live check-in is also a re-homing candidate (after that day's reactions), with check-in rule hits evaluated as of that date (no recency guard). Shared helper for check-in hits used by both services.
  - Tests: service — fever reaction alert + same-day check-in 38.3 °C: delete the reaction → the Alert moves to the check-in (same id, status, `readAt`, message); without a qualifying check-in the Alert is soft-deleted with the reaction (unchanged behaviour); Undo of the delete does not create a second live Alert.
  - Satisfies: AC29 (one Alert per rule/day across reactions and check-ins), spec 005 B6
  - Note: test-first — `reaction-service.checkin-rehome.test.ts` failed 3/5 before the change. `checkInHitsAsOf({dailyHealth, modules}, date)` (new `checkin-hits.ts`) is shared by both services. `ReactionService` gains read-only deps `dailyHealth` and `modules` (wired in `services.ts`); `rehome` appends the day's live check-in after that day's reactions and now also updates `relatedType` when an Alert moves. `updateGroup` and `delete` transactions include `dailyHealth` (`EDIT_TABLES`/`DELETE_TABLES` constants). Undo keeps skipping a red-flag Alert whose `dedupKey` has a live Alert. Existing 005 tests unchanged and green.

## Phase D — Check-in hooks & UI
Goal: the check-in form and its Today/Quick-add/Journal entry points work end to end · Exit criteria: RTL tests T1, T4, T6–T11, T13, T14, T16–T19, T21, T31, T33 pass (role/label queries); axe clean on `/log/checkin/:date`; 6-tap path verified.
- [x] 006-D1 — `useCheckIn(date)` hook and route resolution
  - Files: `src/features/daily-health/hooks/useCheckIn.ts`, `src/features/daily-health/routes.tsx` (+ tests)
  - Do: Live row via `useLiveQuery`; 500 ms debounced `patch` per form; `finish` on Done, route leave and `visibilitychange → hidden`, returning red-flag result to the notice API; route `/log/checkin/:date` resolves via `resolveCheckInDate` (future/invalid → redirect to today, no row created); the route date stays authoritative across midnight.
  - Tests: hook tests with fake timers — debounce, finish triggers (Done, unmount, hidden), T31, T32 (fixed clock crossing midnight keeps the route date).
  - Satisfies: AC1, AC3, AC27, AC31, AC32
  - Note: mechanical choices — `useCheckIn(date, {onFinish})` returns `{loaded, row, values, set, flush, finish, saveFailed}`: `set` shows the change at once (an overlay over the stored row, Bristol cleared on screen when `bmCount` is 0) and schedules one 500 ms debounced `patch` per form; writes are serialized; `finish` flushes first (the debounce/finish race in Risks), then calls `DailyHealthService.finish` and passes the result to `onFinish` (the notice hook-up is D6). Done always finishes; unmount and `visibilitychange → hidden` finish only when something changed since the last finish (else they just flush), so Done-then-leave emits once. `routes.tsx` exports `CHECKIN_ROUTE`, `checkInPath(date)` and `CheckInRoute` (resolves `:date` with `resolveCheckInDate` and the services clock; future/invalid → `<Navigate replace>` to today's check-in, no row). The route contribution itself is registered with the module in D2 (its task lists the route), since the form it renders is built there.
- [x] 006-D2 — CheckInForm shell, Feelings section, section summaries
  - Files: `src/features/daily-health/components/{CheckInForm,SectionSummary,FeelingsSection}.tsx`, `src/features/daily-health/index.ts` (module `daily-health`: route, `checkInSections` order Feelings · Sleep · Bowel · Ostomy · Body · Fluids · Notes) (+ tests)
  - Do: Header "Check-in · Oct 24" + "Everything is optional. Saves as you go."; sections rendered from `registry.enabled()` contributions; five ScalePickers unset by default with anchors (positive "0 Very low … 10 Very good", pain "0 No pain … 10 Worst imaginable") and Clear → `undefined`; filled sections collapse to summaries ("Sleep · 7.5 h · Good ✎") on reopen; Done button.
  - Tests: RTL T1 (header copy with fixed clock/tz), T4 (a11y: unset, anchors, Clear), T7 (collapsed summaries).
  - Satisfies: AC1, AC2, AC4, AC7
  - Note: mechanical choices — `CheckInSectionContribution` (application/modules/types.ts) gains `section?: unknown` (React-free, like `TodayContribution.component`), narrowed by the form to `CheckInSection {heading, Component, summary(values)}` (`components/check-in-section.ts`, exported from index). Contributions live in `features/daily-health/contributions.ts` (Feelings order 10; Sleep 20 · Bowel 30 · Ostomy 40 · Body 50 · Fluids 60 · Notes 70 reserved for D3–D5) and are registered with `dailyHealthRoutes` on the `daily-health` module in `app/modules.ts`. `CheckInScreen` (in `CheckInForm.tsx`) wraps the form in D1's `CheckInRoute`; the route is full-screen. Sections that have a summary when the row first loads start collapsed (decided once per open); the summary is a button "<Heading> · <summary> ✎" (accessible name "…, edit"). Feelings summary lists only the set scales ("Overall 6 · Pain 3"). Done awaits `finish` and returns to router state `returnTo` (a path) or `/today`. Anchors use the ScalePicker "0 = …" format from A2. A save failure shows a calm inline line; the value stays on screen.
- [x] 006-D3 — Sleep and Bowel sections
  - Files: `src/features/daily-health/sections/sleep/SleepSection.tsx`, `src/features/daily-health/sections/bowel/{BowelSection,BristolSheet}.tsx` (+ tests)
  - Do: Sleep hours stepper (0.5 step, typed to 0.25, 0–24), "Same as last (7.5 h)" chip (hidden if none); quality chips Poor/Fair/Good/Very good → 1–4, tap selected to clear. Bowel (bowel module): BM stepper unset by default (0–30), "Stool type (most typical today)" sheet types 1–7 (no "Not sure"), hidden and cleared when `bmCount = 0`; "Passed gas?" Yes/No, tap again to clear.
  - Tests: RTL T8, T9, T10 (shown by module default), T11 (sheet, bmCount 0 hides/clears).
  - Satisfies: AC8, AC9, AC10, AC11, AC12
  - Note: mechanical choices — shared controls `components/NumberStepper.tsx` (optional value; − / + by `step` within range; from unset − gives min and + gives min + step; Clear; optional typed decimal input saved only when valid, else "Check the value") and `components/ToggleChips.tsx` (single choice, tap the selected chip again to clear, ✓ + fill), both exported from the feature index together with `GasQuestion` for the ostomy section (D4). Sleep: "Same as last" reads live rows of [D − 7, D − 1] through `sameAsLastSleep`. Bowel: the stool-type button opens `BristolSheet` (radio list 1–7, Clear when set); it is hidden when `bmCount` is 0 and `useCheckIn` clears the type with the count. Summaries: Sleep "7.5 h · Good"; Bowel "1 movement · Type 4 · Gas: yes". The Sleep section is a core contribution (order 20); the Bowel section is contributed by the `bowel` module (`bowelCheckInSections`, order 30) in `app/modules.ts`. Tests in `sections/SleepBowelSections.test.tsx` (role/label queries).
- [x] 006-D4 — Ostomy section and dual-module display
  - Files: `src/features/ostomy/components/OstomySection.tsx`, `src/features/ostomy/index.ts` (`checkInSections` contribution for module `ostomy`) (+ tests)
  - Do: "Bag emptied" stepper → `ostomyOutput.emptyings`, "Output" chips → consistency codes, optional "Volume" in the user's fluid unit → `volumeMl` (stored ml, shown back in the entry unit), "Passed gas?" → shared `gasPassed`; both Bowel and Ostomy sections render when both modules are enabled; changing profile ostomy only changes which sections show.
  - Tests: RTL T13 (codes), T14 (both modules; past rows unchanged), AC15 display round trip.
  - Satisfies: AC13, AC14, AC15
  - Note: mechanical choices — the section reuses the daily-health `NumberStepper`, `ToggleChips` and `GasQuestion` through that feature's index; each change writes the whole merged `ostomyOutput` (the service drops it when every sub-field is cleared). Volume is a decimal field in `settings.units.fluid` converted with `volumeToMl`/`volumeFromMl`; outside 0–5,000 ml it shows "Check the value" and is not saved. The contribution (`ostomyCheckInSections`, order 40) is registered on the `ostomy` module in `app/modules.ts`. `CheckInSection.summary` gained a second argument `{fluidUnit}` (read from settings by the form) so the ostomy summary shows the volume in the user's unit ("Emptied 2 times · Watery · 10 fl oz · Gas: no"). No module-toggle UI was needed: T14 enables both modules through `settings.modules` (Risks).
- [x] 006-D5 — Body, Fluids and Notes sections
  - Files: `src/features/daily-health/sections/{BodySection,FluidsSection,NotesSection}.tsx`, `src/features/daily-health/components/FluidOverride.tsx` (+ tests)
  - Do: Weight decimal + kg|lb toggle (default `settings.units.weight`), `meta` "last: 68.2 kg" never prefilled, out-of-range "Check the value" and not saved; Temperature 0.1 + °C|°F, same validation; Fluids "900 ml from 5 drinks [Edit]" from `fluidAutoMl`, Edit → override in display unit (stored int ml), "1,200 ml · edited (auto: 900 ml) [Reset to auto]", "1 item not counted (no volume)"; Notes ≤ 2,000 chars.
  - Tests: RTL T16, T17, T18 (nothing stored for auto), T19 UI part, T21.
  - Satisfies: AC16, AC17, AC18, AC19, AC20, AC21
  - Note: mechanical choices — sections live in `sections/` (core contributions: Body 50, Fluids 60, Notes 70). Body uses one `MeasureField` (decimal input + `SegmentedControl` unit, default from settings); a value is saved only when `isWeightInRange`/`isTemperatureInRange` and the schema's one-decimal rule both pass, else "Check the value" (a value with more decimals is not rounded); changing the unit re-reads the entered number in the new unit. "last: 68.2 kg" is the most recent earlier check-in weight, shown as the field's description, never prefilled. Fluids reads the day's meals live through `fluidAutoMl` and formats with `displayMl`/`displayFlOz` + `Intl.NumberFormat` ("1,200 ml"); Edit opens `FluidOverride` prefilled with the current total in the display unit, saves integer ml 0–10,000 (fl oz via `volumeToMl`), Reset clears the override; the summary shows only when an override exists ("1,200 ml · edited"). Notes is a 2,000-char textarea whose text is kept locally while typing (the stored value is trimmed, which would otherwise drop a trailing space at each autosave). The D4 dual-module test now expects the full section list.
- [x] 006-D6 — Today card, Quick-add tile, Fluids tile, red-flag notice, Journal entry points
  - Files: `src/features/daily-health/components/{TodayCheckInCard,CheckInJournalMarker}.tsx`, `src/features/daily-health/index.ts` (`todayContributions`, `addSheetTiles`), `src/features/meals/components/MealTallyTiles.tsx` (Fluids tile uses `effectiveFluidMl`) (+ tests)
  - Do: Today card "How are you today? [Check in ▸]" → compact "☀ Checked in · Overall 6 · Pain 3 [Edit]" (only set fields); Quick-add Check-in tile "Done ✓" when today's row exists (still opens form); Fluids tile shows override when present; after Done/leave, show `RedFlagNotice` (005) with the check-in line on the screen returned to; Journal day check-in marker only when a row exists and "Add entry for this day" → Check-in opens `/log/checkin/<date>`; no missed-day copy anywhere.
  - Tests: RTL T6, T19 Today tile part, T22 notice part (non-modal, exact line), T30 RTL part, T33 (no marker; copy scan for "missed").
  - Satisfies: AC6, AC19, AC22, AC30, AC33
  - Note: `TodayCheckInCard` (today-cards order 5: "How are you today? [Check in ▸]" → compact "☀ Checked in · Overall 6 · Pain 3 [Edit]", Overall/Pain only when set; opens `/log/checkin/<today>` with `returnTo: '/today'`); Quick-add "Check-in" tile (order 4) with a live "Done ✓" status — `AddSheetTile` gained an optional React-free `status` component rendered by `QuickAddSheet`, label key `quickAdd.checkIn` in `app/strings.ts`; the tile opens a new dateless route `/log/checkin` that `CheckInRoute` resolves to today (the tile has no clock); the Today Fluids tile now shows the effective total (`useDailyAggregate` passes the day's check-in to `buildDailyAggregate`, which uses `effectiveFluidMl`); after Done/leave on Today the existing 005 `TodayCareNotice` shows the check-in line (no second notice component). `QuickAddSheet.test` tile list now includes Check-in. Tests: `components/TodayCheckIn.test.tsx` (T6, T19 Today part, T22 notice part, 6-tap path) and the T33 copy scan in `strings.test.ts`.
  - Note: Journal part — per the master plan spec gap "Journal tab has no owning spec", whose default "Plans add minimal row contributions only" the user accepted (coordinator, 2026-10-27, option 1): `ModuleDefinition` gains `journalContributions` (`JournalContribution {id, order, slot: 'journal-day' | 'journal-add', component}`, React-free) and `/journal/:date` (app shell `JournalScreen`) now renders, for a valid date, its h1 "Journal" with the date as a meta line, the `journal-day` contributions, and an "Add entry for this day" group of `journal-add` contributions; `/journal` and invalid dates keep the 001 empty state. Contributions: daily-health `CheckInJournalMarker` ("Check-in ✓", only when the date has a live row; nothing otherwise, no missed-day copy) and `CheckInJournalAddEntry` ("Check-in"), both opening `/log/checkin/<date>` with `returnTo: /journal/<date>`; the core module also contributes 005's `TodayCareNotice` to `journal-day` so a red flag from a Journal-day check-in shows its notice on the screen returned to (AC22 / D6 "on the screen returned to"). No day list, filters, search or other entry types were added. Tests: `components/CheckInJournal.test.tsx` (T30 RTL part, T33). Phase D exit: axe check added to `test/e2e/a11y.spec.ts` ("spec 006 check-in": form, Bristol sheet, collapsed summaries) — passes on Chromium mobile-390/mobile-360 (WebKit unavailable, user-approved); full Chromium E2E 140/140. The 6-tap path is verified in RTL as 5 scale taps + Done after opening from the Today card (the card tap itself makes 7 — see report).

## Phase E — Fixtures, E2E & docs
Goal: export shape locked, end-to-end proof, documentation · Exit criteria: golden fixture round-trips; E2E T2, T30, T35 pass at 390×844 incl. offline with network guard; docs merged.
- [x] 006-E1 — Golden v1 export fixture rows for 006 (high-risk: export format)
  - Files: `src/test/fixtures/export/v1.json`, `src/application/transfer/golden-v1-006.test.ts`
  - Do: Add a bowel row, an ostomy row, a row with `fluidMlOverride`, a notes-only row, a check-in red-flag Alert; parse with current schemas and re-serialize deep-equal. (CSV derived columns are built and tested in 007.)
  - Tests: export T34 (JSON part).
  - Satisfies: Export impact (spec §Data)
  - Note: golden exports are never edited in place (testing.md "kept forever"; same choice as 005-review SF-2), so the rows go into a new file `src/test/fixtures/export/v1-006.json` = `v1-005.json` unchanged + `dailyHealth` (bowel row with sleep, weight and a 38.3 °C temperature; ostomy row with `ostomyOutput` and a °F temperature; a row with `fluidMlOverride` and weight in lb; a notes-only row) + a check-in `redflag.fever` Alert (`relatedType: 'daily_health'`); `v1.json` and `v1-005.json` are untouched. `golden-v1-006.test.ts` parses it with the current schemas and re-serializes deep-equal, checks every other table equals the 005 file, and checks the current rules reproduce the stored Alert's dedupKey for its row.
  - Note: test harness — the intermittent "DatabaseClosedError" unhandled rejection in the unit suite was a teardown-order issue: test files call `dispose()` in their own `afterEach`, which runs before RTL's automatic cleanup, and a `profile.updated`/`settings.updated` event starts an un-awaited module-registry refresh. `createTestServices().dispose()` now unmounts first (jsdom only), lets a pending refresh settle, then closes the database (reproduced with a settings update + dispose, then two clean full runs). One RTL lookup in `OstomySection.test.tsx` now waits for the field (`findByRole`). App code unchanged; the registry's `void refresh()` has no catch, so an app-side close during a refresh would also surface as an unhandled rejection (reported, not changed).
- [x] 006-E2 — E2E: 6-tap check-in, past day, offline
  - Files: `test/e2e/checkin.spec.ts`, `test/e2e/checkin-offline.spec.ts`
  - Do: T2 Today card → 5 scales → Done = 6 taps and row stored; T30 Journal day → check-in for a past date; T35 complete a check-in with `context.setOffline(true)` and the network guard; reload mid-entry keeps values (autosave).
  - Tests: E2E (Playwright `mobile-390`, Chromium + WebKit).
  - Satisfies: AC2, AC3, AC30
  - Note: tap count per docs/ux/000-app-ui.md §5 F7 ("Minimal: 5 scales + Done = 6 taps from Today card", coordinator 2026-11-03): the card tap that opens the check-in is not counted; T2 resets the counter on the open form and asserts 6 (5 scales + Done), then checks the stored values via the compact card and the collapsed summary. Also covered: AC3 reload mid-entry (value and notes kept after the 500 ms autosave), T30 Journal "Add entry for this day" → past-date check-in → Done back on the Journal day with the marker, AC31 future-date redirect. T35 runs offline with the network guard; the e2e locale (en-US) defaults the temperature unit to °F, so it enters 101.0 °F (AC22's °F case). Environment: Chromium projects only (mobile-390, mobile-360); WebKit unavailable — user-approved. Full Chromium E2E 150/150.
- [x] 006-E3 — Documentation
  - Files: `docs/USER_GUIDE.md`, `docs/platform/DATA_MODEL.md`, `docs/platform/SCHEMA_HISTORY.md`, `docs/ux/000-app-ui.md`, `docs/ROADMAP.md`, `docs/specs/006-daily-checkin.md` (AC checkboxes)
  - Do: User guide "Daily check-in" (optional fields, autosave, fluids override, past days); record DM-006-1..3 (sleepQuality 1–4 — notify spec 009 metric `checkin.sleepQuality`); UX deltas (BM stepper unset, "most typical today", ostomy label mapping, not-counted fluids, both sections).
  - Tests: `npm run lint:copy`.
  - Satisfies: Definition of Done (docs)
  - Note: USER_GUIDE gains "Daily check-in" (optional fields, autosave, sections, fluids override, care notes, past days via Journal, no missed-day copy). SCHEMA_HISTORY records spec 006 as part of Dexie v1 / exportVersion 1 (DM-006-1..3, golden `v1-006.json`); DATA_MODEL gets a 006 "checked against code" line with the spec 009 `sleep.quality` 1–4 note (spec 009 §metrics already says "scale per spec 006"). UX doc §6.7 gets the spec 006 deltas (BM stepper unset, "most typical today", ostomy label → code mapping and D-6 resolution, not-counted fluids, both sections, minimal Journal entry points). ROADMAP 006 → In review (spec AC checkboxes were ticked as each was verified). `npm run lint:copy` passes.

## AC coverage
| AC | Task(s) |
|---|---|
| AC1 | 006-D1, 006-D2 |
| AC2 | 006-D2, 006-E2 |
| AC3 | 006-C1, 006-C2, 006-D1, 006-E2 |
| AC4 | 006-D2 |
| AC5 | 006-A1, 006-C1, 006-C2 |
| AC6 | 006-D6 |
| AC7 | 006-D2 |
| AC8 | 006-B1, 006-B3, 006-D3 |
| AC9 | 006-A1, 006-D3 |
| AC10 | 006-D3 |
| AC11 | 006-A1, 006-A2, 006-B1, 006-D3 |
| AC12 | 006-B1, 006-D3 |
| AC13 | 006-A1, 006-A2, 006-D4 |
| AC14 | 006-C2, 006-D4 |
| AC15 | 006-B1, 006-D4 |
| AC16 | 006-A1, 006-B1, 006-D5 |
| AC17 | 006-A1, 006-B1, 006-D5 |
| AC18 | 006-B3, 006-D5 |
| AC19 | 006-B3, 006-C2, 006-D5, 006-D6 |
| AC20 | 006-B3, 006-C2, 006-D5 |
| AC21 | 006-A1, 006-C2, 006-D5 |
| AC22 | 006-B2, 006-C3, 006-D6 |
| AC23 | 006-B2, 006-C3 |
| AC24 | 006-B2, 006-C3 |
| AC25 | 006-B2, 006-C3 |
| AC26 | 006-B2, 006-C3 |
| AC27 | 006-C4, 006-D1 |
| AC28 | 006-B2 |
| AC29 | 006-C3 |
| AC30 | 006-D6, 006-E2 |
| AC31 | 006-B3, 006-D1 |
| AC32 | 006-D1 |
| AC33 | 006-D6 |
| Export impact | 006-E1 |

## Risks & mitigations
- **High-risk: export shape (A1, E1).** DM-006-1 changes `sleepQuality` to 1–4; it must land before Dexie v1 /
  `exportVersion 1` ships, else it needs a Dexie upgrade + importer step. Spec 009's `checkin.sleepQuality` metric must
  use 1–4 — flag to the 009 plan owner.
- **High-risk: red-flag logic (B2).** Absence-is-not-evidence and run-start dedup are subtle; covered by table-driven
  tests and the DST-week fixture. Thresholds only in `RED_FLAG_THRESHOLDS`.
- **Open questions implemented as proposed, pending confirmation:** Q-006-1 (BM **and** gas both required), Q-006-2 (no
  high-output ostomy flag in v1), Q-006-3 (sleep quality 1–4), Q-006-5 (BM stepper starts unset).
- **Spec gap — reconcile window vs recency guard:** AC27/Technical Design reconcile only today and yesterday, while
  the recency guard allows `today − 2`. Plan follows the spec literally (today + yesterday in reconcile; `finish`
  honours today − 2); confirm whether reconcile should also cover today − 2.
- **Spec gap — `redflag.severe_pain.checkin` and `redflag.no_output_gas` message keys** are defined here, not in spec
  005's B7 table; both are added to the single `messages.ts`.
- **Spec gap — delete of a check-in:** `DailyHealthService.delete/restore` and the alert cascade are in the Technical
  Design, but no AC or UX defines a delete control; the service methods are built and tested, no UI is added
  (clearing all fields soft-deletes per AC5).
- **Spec gap — Journal:** AC30/AC33 rely on Journal day rows/"Add entry for this day", which no spec owns; this plan
  contributes only the check-in marker and the Check-in target route.
- **Module toggles UI (AC14)** comes from spec 002/settings; if absent when 006 starts, test both-modules via
  `settings.modules` directly.
- **Autosave + finish on `visibilitychange`** can race the debounce; flush pending patch before `finish`.

## Rollback / data safety
- Schema changes are pre-release and additive (except the `sleepQuality` scale, which has no stored data before v1);
  no migration runs, so reverting is safe; rows written stay valid v1 rows and are exportable via 007.
- Autosave writes go through the base repository with change log; clearing all fields soft-deletes and setting a field
  revives the same row, so nothing is hard-deleted. Red-flag Alerts are never removed by edits.
- `drafts` are not used here; the entity itself is the autosave, so an app kill loses at most the last 500 ms.

## Verification
- `npm run lint && npm run lint:copy && npm run typecheck && npm test && npm run build && npm run test:e2e`
- Manual on a phone (installed PWA, airplane mode): Today card → 5 scales → Done in 6 taps; close the app mid-entry
  and reopen (values kept); collapse/expand sections; Same as last; Bristol sheet; enable ostomy and see both
  sections; enter 38.3 °C and see the calm notice on return; three days of 0 BM + no gas; fluids override and reset;
  open a past day from Journal; try a future date URL (redirects); screen reader reads anchors and Clear.

## Done checklist
- [x] All 33 acceptance criteria in docs/specs/006-daily-checkin.md are met and checked off.
- [x] Tests per `testing.md` pass (domain unit incl. DST, repository integration incl. one-per-day invariant, service with fixed Clock, RTL, E2E at 390×844 incl. offline, golden fixture); `npm run lint` and `npm run typecheck` clean. (E2E on Chromium mobile-390/mobile-360 only; WebKit unavailable in this environment — user-approved.)
- [ ] `code-reviewer` run with no open blocking findings.
- [ ] `regression-impact-analyzer` run (touches schemas, `domain/alerts`, `domain/aggregates`, shared `ui/`).
- [x] Docs updated: `docs/USER_GUIDE.md` (check-in), `docs/platform/` (DATA_MODEL, SCHEMA_HISTORY), UX deltas.
- [x] `docs/ROADMAP.md` status updated.
