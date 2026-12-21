# Plan — 002 Patient profile
Spec: docs/specs/002-patient-profile.md · Branch: feat/002-patient-profile · Release: v1 · Estimate: 5 sessions · Status: In review
Depends on: plans/001-project-scaffold-plan.md (all phases); plans/003-diet-stages-plan.md tasks 003-B2 + 003-C2 for setup step 3 (AC11 — stub `DietStageService`/`StagePicker` until they land); spec 007 for the real "Restore from a backup" import (AC1–AC2 UI path)

## Approach
Build the profile vertically on top of 001: first the domain (strict `PatientProfileSchema` + `CareTeamMemberSchema`,
procedure and constraint-suggestion reference, `normalize`, `calendarDaysBetween`, day counters, setup-card selection,
clock-dependent validation, More-row summary), then `ProfileRepository`/`MetaRepository` keys and `ProfileService`
(setup steps, onboarding completion, edits with the ostomy → module-override side effect in one transaction, care team,
card dismissal), plus the ostomy/bowel `defaultEnabled` rules in the registry. Hooks (`useProfile`, `useToday`,
`useDayCounters`) feed the six-step first-run flow, `/more/profile`, `/more/care-team`, the Today header counters and
setup cards, and the Preferences day-counter / tracking-section groups. No Dexie bump and no export-format change —
only a non-indexed `settings.dayCounters` field — so risk to stored data is low, but profile writes still go through the
base repository with change rows.

## Progress
| Phase | Tasks | Done |
|---|---|---|
| A — Schema & domain | 4 | 4 |
| B — Repository, service & registry | 5 | 5 |
| C — Hooks & first-run UI | 6 | 6 |
| D — Profile, care team, Today & Preferences UI | 4 | 4 |
| E — E2E & docs | 2 | 2 |

## Phase A — Schema & domain
Goal: pure, fully tested profile model and calculations · Exit criteria: `npm test` green for `src/domain/**`
(schema, reference, normalize, day-diff, day-counters, setup-cards, validation, summary); fixtures committed; AC3 (codes),
AC4–AC6, AC8–AC10, AC13, AC24–AC27, AC36–AC39 (logic) verified by unit tests.

- [x] 002-A1 — Patient profile and care-team schemas; settings `dayCounters`
  - Files: `src/domain/schemas/patient-profile.ts`, `src/domain/schemas/patient-profile.schema.test.ts`, `src/domain/schemas/settings.ts`, `src/test/factories/profile.ts`, `src/test/fixtures/export/{v1-profile-partial.json, v1-profile-full.json}`
  - Do: replace the 001 stub with strict `PatientProfileSchema` per spec §Data (all clinical fields optional; `procedureOther` 1–120 iff `other`; `ostomyTemporary` only when `ostomy ≠ none`; `plannedReversalDate` only when `ostomyTemporary === true`; `dischargeDate ≥ surgeryDate` and `plannedReversalDate ≥ surgeryDate` when both present; lists ≤ 50 × 1–60 chars default `[]`; `careTeam` ≤ 20); `CareTeamMemberSchema` (name 1–80, role 1–60, phone 3–30 `/^[0-9+()\-\s]+$/` with ≥ 3 digits); pure `normalizeProfileFields(p)` that removes `ostomyTemporary`/`plannedReversalDate` per AC9; add `dayCounters {sinceSurgery, atHome}` default `{true,true}` to `SettingsSchema`.
  - Tests: unit — refinements (Other w/o name, date order), removal rules, 51st list entry and 21st member rejected, phone with < 3 digits rejected, settings without `dayCounters` parses to defaults, both fixtures parse.
  - Satisfies: AC4, AC8, AC9, AC13 (max 50), AC14 (field rules), AC15 (max 20), AC28 (schema)
  - Note: mechanical choices — refinement issues use stable message codes (`PROFILE_ISSUES`, copy comes later from `strings.ts`); `PatientProfileObjectSchema` (unrefined) is exported for form `.pick()`; "`ostomyTemporary` only when `ostomy ≠ none`" is applied literally (rejected only when `ostomy === 'none'`), matching AC9's removal rule; `procedureOther` with any procedure other than `other` is rejected; text fields are trimmed (DATA_MODEL §1.1). The procedure code list lives in the schema file until 002-A2 adds `domain/reference/procedures.ts`.
  - Note: the golden `v1-minimal.json` is kept unchanged (it predates `dayCounters`); its tests now expect the parsed default. Existing tests that built profile/settings literals were updated for the new required lists/default (no behaviour change).
- [x] 002-A2 — Procedure and constraint reference; text normalisation
  - Files: `src/domain/reference/{procedures.ts, constraint-suggestions.ts}`, `src/domain/text/normalize.ts` (create if 004 hasn't), `src/domain/text/normalize.test.ts`, `src/domain/profile/constraints.ts`, `src/domain/profile/constraints.test.ts`
  - Do: procedure codes `lar|colectomy|apr|whipple|hysterectomy|other` with `shortKey`/`nameKey`; nine suggestion codes; `normalize()` (trim, lower-case, strip diacritics); `addConstraint(list, value)` → `{ok, list} | {error: 'duplicate'|'max'|'length'}` storing codes for suggestions and trimmed free text otherwise.
  - Tests: unit — case/diacritic-insensitive dedupe ("Lactose" vs code `lactose`, "Café" vs "cafe"), 1–60 length, 51st → `max`.
  - Satisfies: AC3 (codes), AC12, AC13
  - Note: mechanical choices — `addConstraint` stores a value that normalises to a suggestion code as that code (a tapped chip or the same word typed), otherwise trimmed free text; check order is `length` → `duplicate` → `max` (a duplicate into a full list reports `duplicate`, which the UI ignores silently); result shape is `{ok: true, list} | {ok: false, error}`. Each suggestion's `list` (peanuts/shellfish → allergies, vegetarian/vegan → preferences, others → intolerances) is a hint only; all nine chips are offered under every list per AC12. Label/short/name keys (`procedure.<code>.short|name`, `constraint.<code>`) resolve in `features/profile/strings.ts` (later task). `domain/text/normalize.ts` did not exist, so it was created; `PROCEDURE_CODES`/`Procedure` moved from the schema to `domain/reference/procedures.ts` (re-exported by the schema).
- [x] 002-A3 — Calendar day difference and day counters
  - Files: `src/domain/dates/day-diff.ts`, `src/domain/dates/day-diff.test.ts`, `src/domain/profile/day-counters.ts`, `src/domain/profile/day-counters.test.ts`
  - Do: `calendarDaysBetween(from, to)` by parsing Y-M-D to UTC-midnight epoch (no zone); `dayCounters(profile, today, prefs)` → `{sinceSurgery?, atHome?}` shown only when ≥ 0 and the pref is on; copy assembly "Day {n} since surgery · Day {n} at home" in `features/profile/strings.ts` (later task).
  - Tests: unit — 2026-10-12 → 2026-10-24 = 12; same day = 0; discharge 2026-10-17 → 7; future discharge omitted; missing dates omitted; leap day 2028-02-29; DST transitions in `America/New_York` and `Europe/London`; same instant in `Pacific/Auckland` vs `America/Los_Angeles` gives each zone's local "today".
  - Satisfies: AC24, AC25, AC26, AC27, AC28 (prefs logic)
  - Note: the copy assembly ("Day {n} since surgery · Day {n} at home") is deferred to the `features/profile/strings.ts` task as the plan states; this task delivers only the pure functions. `calendarDaysBetween` throws `RangeError` on an invalid `YYYY-MM-DD` (mechanical); `dayCounters` accepts an absent profile and also omits a surgery counter whose date is after today (spec "shown when ≥ 0"). `domain/dates/day-diff.ts` did not exist yet (003 not started), so 002 created it.
- [x] 002-A4 — Clock-dependent validation, setup cards and More summary
  - Files: `src/domain/profile/{validate.ts, validate.test.ts, setup-cards.ts, setup-cards.test.ts, summary.ts, summary.test.ts}`
  - Do: `validateProfileAgainstToday(input, today)` → error codes for surgery > today, discharge < surgery, reversal < surgery; `pendingSetupCard(profile, dismissed, today)` → `setup.surgeryDate` | `setup.careTeam` | `reversal:<date>` | undefined (reversal when `ostomy ≠ none`, `ostomyTemporary`, `plannedReversalDate ≤ today`; at most one setup card, surgery first); `profileSummary(profile)` → parts `<procedure short> · surgery <Mon D> · <no ostomy|colostomy|ileostomy[ (temporary)]>` omitting unknowns.
  - Tests: unit — each validation code; card priority and dismissal; changed reversal date re-shows; summary with partial/full profiles.
  - Satisfies: AC5, AC6, AC10, AC36, AC37, AC38, AC39
  - Note: mechanical choices — `validateProfileAgainstToday` returns codes in field order (`profile.surgeryDate.afterToday`, plus the A1 codes for discharge/reversal before surgery); date-order rules apply only when both dates are present. `pendingSetupCard` returns one id in the plan's listed order (surgery date → care team → reversal); the two setup cards require `onboardingCompletedAt` (AC37 "setup is complete"; AC38 same behaviour), the reversal card does not (AC39 has no such precondition) and comes after a pending setup card, so it shows once that card is dismissed or resolved. `profileSummary` returns structured parts (`procedure` shortKey, `surgery` LocalDate, `ostomy` + `temporary`); "Mon D" formatting and labels are left to `features/profile` (ADR-0013: no labels in domain). For `procedureType: 'other'` the summary uses the Other short key, not `procedureOther`.
  - Note: Phase A exit verified 2026-10-24 — `npx vitest run src/domain` 14 files / 140 tests green; full `npm test` 66 files / 412 tests green; `npm run lint` (incl. boundary tests), `npm run lint:copy`, `npm run typecheck` clean; fixtures `v1-profile-partial.json` / `v1-profile-full.json` committed. No spec AC ticked yet: every AC in the phase's list also needs a service, hook or UI task (B–D) before it is fully satisfied.

## Phase B — Repository, service & registry
Goal: all profile writes go through `ProfileService` with change rows and post-commit events; module defaults follow the
profile · Exit criteria: `npm test` green for `repositories/dexie/profile-repository.test.ts`,
`application/services/profile-service.test.ts`, `application/modules/ostomy-bowel-defaults.test.ts`; AC2, AC7, AC9,
AC15–AC17, AC20, AC21, AC30–AC32, AC34 verified at service level.

- [x] 002-B1 — Profile repository and meta keys
  - Files: `src/repositories/types.ts`, `src/repositories/dexie/{profile-repository.ts, profile-repository.test.ts, meta-repository.ts}`, `src/app/services.ts`
  - Do: `ProfileRepository extends SingletonRepository<PatientProfile>` (id `"patient-profile"`); typed meta keys `onboardingStep` (0–5) and `ui.dismissedCards` (string[]); wire into `AppServices.repos`.
  - Tests: integration — get undefined before creation; wrong id rejected; meta key round-trip.
  - Satisfies: AC7 (storage), AC20 (storage)
  - Note: mechanical choices — `ProfileRepository` (= `SingletonRepository<PatientProfile>`), `MetaStore`, `OnboardingStep` and the spec 002 meta key types live in `repositories/types.ts` so `application/` can depend on interfaces (it may not import `repositories/dexie`); the Dexie class is `DexieProfileRepository`. The spec 001 `MetaValues` in `db/database.ts` is unchanged; `MetaValueMap` = 001 keys + 002 keys. `MetaRepository.set` rejects an `onboardingStep` outside 0–5 and a non-string-array `ui.dismissedCards`.
- [x] 002-B2 — `ProfileService` setup steps and onboarding completion
  - Files: `src/application/services/{profile-service.ts, profile-service.test.ts}`, `src/app/services.ts`
  - Do: `saveSetupStep(step, patch)` validates (Zod + clock), creates the row `{id, allergies:[], intolerances:[], preferences:[], careTeam:[]}` if absent, applies `normalizeProfileFields`, and in one `uow.run(['profile','meta','changes'])` sets `meta.onboardingStep = max(current, stepIndex)`; `completeOnboarding()` sets `onboardingCompletedAt = clock.now()` + step 5; `ensureOnboardingCompletedAfterImport()` sets `onboardingCompletedAt` if a profile exists without it and returns the landing route (`/today` vs `/setup/surgery`); emit `profile.updated` (no payload) after commit; step 3 index recorded per Risks gap.
  - Tests: service (fake-indexeddb, FixedClock) — row defaults on first step, one change row per write, skip saves no fields but advances step, step index never decreases, event after commit / none on abort, import helper both branches.
  - Satisfies: AC2, AC7, AC9, AC20, AC21
  - Note: step 3 bookkeeping (Risks gap) uses the first option the plan lists: `saveSetupStep('stage', {})` records `meta.onboardingStep = 3` and saves no profile fields (a non-empty patch is rejected); `SetupStep` therefore includes `'stage'` alongside the spec's four. Step indexes: surgery 1, ostomy 2, stage 3, constraints 4, careTeam 5.
  - Note: mechanical choices — a skip/empty patch on an existing row writes no profile version and emits no event (nothing changed) but still advances the step; skip on the first step creates the empty row (one change row). A patch key set to `undefined` removes that field. Clock checks fail with `ProfileValidationError { issues }` (codes only) before any write; schema failures surface as `ZodError` from the repository inside the transaction (aborted, nothing written). `completeOnboarding` re-validates the merged row and writes `onboardingCompletedAt` + step 5 in one transaction; `ensureOnboardingCompletedAfterImport` does not re-validate imported dates against today and leaves `meta.onboardingStep` unchanged. `tz` is refreshed to `clock.tz()` on every setup/complete write. `ProfileService` is wired as `AppServices.services.profile`; the services wiring test was updated for the new key.
- [x] 002-B3 — `ProfileService.update` with ostomy side effect; card dismissal
  - Files: `src/application/services/profile-service.ts`, `src/application/services/profile-service.test.ts`
  - Do: `update(input)` validates (same rules as setup) → one tx over `profile`, `settings`, `changes`: write profile; if `ostomy` value changed, delete `settings.modules.ostomy` and `.bowel` overrides; emit `profile.updated` (+ `settings.updated` when overrides cleared) after commit; returns a flag telling the UI which "Check-ins will now ask about…" variant to show; `dismissCard(cardId)` appends to `meta['ui.dismissedCards']`.
  - Tests: service — one profile change row; overrides cleared in the same tx (change rows share `at`); unchanged ostomy keeps overrides; validation failure writes nothing; dismiss idempotent.
  - Satisfies: AC32, AC33 (validation parity), AC34, AC37, AC38, AC39 (dismissal)
  - Note: the spec sketch types `update` as returning `PatientProfile`, the plan asks for a flag for the message variant; both are met by returning `{ profile, checkInsNowAskAbout? }` (`'ostomy'` when the new value is colostomy/ileostomy, `'bowel'` otherwise; present only when `ostomy` changed, including absent → `none`).
  - Note: mechanical choices — `update` takes the same patch shape as setup (`undefined` clears a field) and keeps `onboardingCompletedAt`/`careTeam`; overrides are removed only if `settings.modules` has an `ostomy` or `bowel` key (otherwise no settings write and no `settings.updated`); other module overrides are kept. `dismissCard` writes `meta` only (no change row, no event). `ProfileService` now also depends on `SettingsStore`.
- [x] 002-B4 — Care-team operations
  - Files: `src/application/services/profile-service.ts`, `src/application/services/profile-service.care-team.test.ts`
  - Do: `addCareMember` (new UUID via `ids`, append, reject 21st), `updateCareMember`, `moveCareMember(id, 'up'|'down')`, `removeCareMember(id)` → `{undo()}` that reinserts at the original index; each a single profile write.
  - Tests: service — ≤ 20, order persistence, move at edges is a no-op, undo restores same position and id.
  - Satisfies: AC14, AC15, AC16, AC17
  - Note: mechanical choices — `addCareMember` returns the new id (spec sketch: `void`; a superset) and throws `CareTeamFullError` at 20; unknown ids throw `EntityNotFoundError('careTeam', id)`; member fields are validated/trimmed by the profile schema on write. Moving past an edge writes nothing and emits nothing. `undo()` is a no-op if the member is already back, and inserts at `min(originalIndex, length)` if the list shrank meanwhile. Every care-team write is one profile version + `profile.updated` after commit. `ProfileService` now also takes the `ids` port.
- [x] 002-B5 — Ostomy / bowel module defaults
  - Files: `src/app/modules.ts`, `src/application/modules/ostomy-bowel-defaults.ts`, `src/application/modules/ostomy-bowel-defaults.test.ts`
  - Do: `hasOstomy(p)`; `ostomy.defaultEnabled = hasOstomy`, `bowel.defaultEnabled = !hasOstomy`; confirm registry `subscribe` re-evaluates on `profile.updated` / `settings.updated` (001-C2).
  - Tests: unit — none / colostomy / ileostomy / absent; override wins; re-evaluation after profile update.
  - Satisfies: AC30, AC31 (registry side)
  - Note: `hasOstomy` lives in `application/modules/ostomy-bowel-defaults.ts` with `ostomyDefaultEnabled`/`bowelDefaultEnabled`; `app/modules.ts` uses them in place of the 001 placeholders, and `ProfileService.update` now reuses `hasOstomy` for the message variant. Confirmed the 001-C2 registry already re-evaluates on `profile.updated`/`settings.updated` (no registry change needed); tests cover none/colostomy/ileostomy/absent/no profile, override precedence, and re-evaluation after profile updates.
  - Note: Phase B exit verified 2026-10-24 — `profile-repository.test.ts`, `profile-service.test.ts`, `profile-service.care-team.test.ts`, `ostomy-bowel-defaults.test.ts` green; full `npm test` 70 files / 471 tests; `npm run lint` and `npm run typecheck` clean. Spec ACs ticked: AC9 (removal on save, all write paths go through `ProfileService`) and AC30 (registry evaluation). AC2, AC7, AC15–AC17, AC20, AC21, AC31, AC32, AC34 are verified at service level only and stay open until their UI/import parts (C, D, spec 007) land.

## Phase C — Hooks & first-run UI
Goal: complete, resumable, skippable first-run flow · Exit criteria: RTL suites green for every setup screen and
`onboarding-flow.test.tsx`; AC1–AC23 checked in spec (AC11 against the 003 picker or a stub, see Risks).

- [x] 002-C1 — Read hooks
  - Files: `src/features/profile/hooks/{useProfile.ts, useDayCounters.ts}`, `src/features/_shared/useToday.ts`, `src/features/onboarding/hooks/useOnboardingStep.ts`, `*.test.tsx`
  - Do: `useProfile()` = `useLiveQuery(repos.profile.get)`; `useToday()` = `localDateOf(clock.now(), clock.tz())` refreshed on `day.rolledOver`; `useDayCounters()` combines profile, `settings.dayCounters`, `useToday()`; `useOnboardingStep()` reads meta.
  - Tests: hook tests — counters recompute after FixedClock passes midnight and `day.rolledOver` is emitted.
  - Satisfies: AC27, AC29
  - Note: mechanical choices — `useProfile()` returns `undefined` while loading and `null` when no row exists (so screens can tell "loading" from "no profile"); `useOnboardingStep()` returns 0 when the key is absent. `useToday()` subscribes to `day.rolledOver` on the event bus as the plan specifies (the event carries a date only); `useDayCounters()` reads `settings.dayCounters` through the settings feature's public `useSettings`. `useToday` is exported from `features/_shared/index.ts`.
- [x] 002-C2 — Welcome, setup layout and resume guard
  - Files: `src/features/onboarding/{index.ts, strings.ts, components/Welcome.tsx, components/SetupLayout.tsx, routes.tsx, Welcome.test.tsx, onboarding-flow.test.tsx}`, `src/app/shell/FirstRunGuard.tsx`, `src/app/modules.ts`
  - Do: `/welcome` with the three UX §6.1 statements, **Get started** → `/setup/surgery`, **Restore from a backup** → 007 import route (hidden until the data-transfer module contributes it — see Risks), post-import landing via `ensureOnboardingCompletedAfterImport`; `SetupLayout` with Back (prefilled previous step), "Step n of 5" dots, Skip for now / Next|Finish sticky bar, `fullScreen` route meta; guard extension: no profile → `/welcome`, incomplete → step `onboardingStep + 1`, complete → `/welcome` and `/setup/*` redirect to `/today`.
  - Tests: RTL — welcome copy and buttons; Back prefill; resume lands on step k+1; redirects after completion.
  - Satisfies: AC1, AC2 (landing), AC19, AC20, AC23
  - Note: user decision 2026-10-24 (Q1, option a) — `/setup/done` is exempt from the completed-onboarding redirect; `/welcome` and every other `/setup/*` path still redirect to `/today` (AC21 vs AC23 conflict).
  - Note: "Restore from a backup" renders only when an enabled module contributes the spec 007 route `/more/data` (none yet → hidden, per the accepted master default). Reaching that route before setup (the first-run guard only exempts `/welcome` and `/setup/*`, spec 001 AC21) and calling `ensureOnboardingCompletedAfterImport` for the post-import landing are left to spec 007's import flow; AC1/AC2 stay open until then.
  - Note: mechanical choices — routes are contributed by the `core` module from `features/onboarding/routes.tsx` (all `fullScreen`); the 001 `WelcomePlaceholder` route/file and its strings were removed and the router/bootstrap tests updated for the real screen and the resume rule. Guard: no profile → `/welcome`; incomplete → `resumeSetupPath(meta.onboardingStep)` for non-setup routes, while `/welcome` and earlier `/setup/*` steps stay reachable for Back. Steps 1–5 temporarily render a `SetupPending` screen (Skip/Next save the step) until C3–C6 replace each one. The "Back prefill" check is done in C3, the first step with fields. Shared flow-test helper: `src/test/utils/renderApp.tsx`.
- [x] 002-C3 — Setup step 1: surgery
  - Files: `src/features/onboarding/components/{SetupSurgery.tsx, SetupSurgery.test.tsx}`, `src/features/profile/strings.ts`
  - Do: procedure chips (radiogroup, ≥ 48 px) with full-name meta line; "Procedure name" field for Other; native date pickers for surgery and discharge; inline blocking messages (AC4–AC6 copy); `useDraft('setup-surgery')`; Next/Skip → `saveSetupStep('surgery', patch|{})` → `/setup/ostomy`, draft deleted.
  - Tests: RTL by role/label with FixedClock — Other empty blocked, discharge < surgery blocked until fixed/cleared, future surgery blocked, skip saves nothing, draft restored.
  - Satisfies: AC3, AC4, AC5, AC6, AC7
  - Note: mechanical choices — the surgery fields, their checks and patch builder live in `features/profile/components/SurgeryFields.tsx` (with `LocalDateField`, `TextField`), exported through the profile index for reuse by `/more/profile` (D1). Procedure chips reuse the 001 `SegmentedControl` (radiogroup, 48 px targets; a chosen procedure can be changed but not unselected). Blocking messages appear after Next is tapped and update live; the surgery picker has `max = today`. Only fields that have a value, or that the stored profile already has, are sent, so emptying a field removes it. The step draft is restored automatically (AC20 "restored from the step's draft"); `useDraft` gained an additive `loaded` flag for this. Save failures show the 001 `SaveErrorBanner`. Feature tests call RTL `cleanup()` before disposing the DB, because forms flush pending drafts on unmount.
- [x] 002-C4 — Setup steps 2–3: ostomy and stage host
  - Files: `src/features/onboarding/components/{SetupOstomy.tsx, SetupOstomy.test.tsx, SetupStage.tsx, SetupStage.test.tsx}`
  - Do: ostomy radio rows (56 px) No/Colostomy/Ileostomy; `YesNo` "Is it temporary?" (unanswered allowed) and optional reversal date when Yes; reversal < surgery blocked; info note; `SetupStage` renders `StagePicker` from `features/diet-stages` index, "Since" date (default today, max today), Next → `DietStageService.setInitialStage` → `/setup/constraints`, Skip → navigate only; drafts `setup-ostomy`, `setup-stage`.
  - Tests: RTL — field visibility rules; switching to No clears temporary/reversal on save; reversal validation; stage step with stub `DietStageService` (called on Next, not on Skip).
  - Satisfies: AC8, AC9, AC10, AC11
  - Note: user decision 2026-10-24 (Q2, option a) — 003 isn't built, so `features/diet-stages/index.ts` exports placeholders (`StagePicker` showing "Choosing a diet stage arrives in a later update…", `useSetInitialStage()` → `undefined`) that plan 003-C2 replaces. Until then `/setup/stage` can only be skipped (Next disabled with the visible reason "Pick a stage, or skip for now."). `SetupStage` takes optional `Picker`/`setInitialStage` props, so the AC11 tests use a stub picker and stub service: Next calls `setInitialStage(code, since)` then `saveSetupStep('stage', {})`; Skip calls only the latter. AC11 stays open until 003-B2/003-C2 land.
  - Note: mechanical choices — the ostomy fields live in `features/profile/components/OstomyFields.tsx` (reused by D1): native radio rows (56 px) in a fieldset; "Is it temporary?" uses the 001 `SegmentedControl` Yes/No (the plan's `YesNo` doesn't exist; unanswered stays absent); the reversal date shows only for Yes. Fields that no longer apply are sent as `undefined`, and the service normalisation removes them as well (AC9). "Since" defaults to today with `max = today`. A shared `onlyChangedFields` helper sends only fields that have a value or exist on the stored profile.
- [x] 002-C5 — Setup step 4: constraints
  - Files: `src/features/profile/components/{ConstraintListEditor.tsx, ConstraintListEditor.test.tsx}`, `src/features/onboarding/components/{SetupConstraints.tsx, SetupConstraints.test.tsx}`
  - Do: three lists (Allergies, Intolerances, Preferences) each with **+ Add** → text field + nine suggestion chips; removable chips; duplicate silently not added; 51st shows "That's the maximum for this list."; editor reused by `/more/profile`; draft `setup-constraints`.
  - Tests: RTL — suggestion stores code, free text trimmed, duplicate ignored, max message, remove chip.
  - Satisfies: AC12, AC13
  - Note: mechanical choices — each list is a section (h2) with removable chips (`Remove <label>` buttons); **+ Add** opens a text field (max 60, Add button or Enter) plus the nine suggestion chips, all nine under every list. Suggestion codes are shown with their labels (`constraintLabel`). Duplicates and blank text are silently ignored; the 51st entry shows the max message (`role="status"`). Next saves all three lists; Skip saves none. The step tests for C3–C5 now sit beside their components, as the plan's file lists say (moved in this commit).
- [x] 002-C6 — Setup step 5 and done screen
  - Files: `src/features/profile/components/{CareTeamMemberForm.tsx, CareTeamMemberForm.test.tsx}`, `src/features/onboarding/components/{SetupCareTeam.tsx, SetupDone.tsx, SetupDone.test.tsx}`
  - Do: member form (visible labels; Name; Role chips Surgeon · Oncologist · Nurse · Dietitian · GP · Other → 1–60 text; Phone `type="tel"` `inputmode="tel"`), inline validation; "+ Add another person" disabled at 20 with message; Finish/Skip → `completeOnboarding()` + `storagePersist.request()` once → `/setup/done` showing counters (if dates and prefs), current stage (if set, via diet-stages index), backup tip, **Go to Today**.
  - Tests: RTL — phone rules, 21st add disabled copy, Finish and Skip both complete onboarding and call persist once, done screen omits unknown parts, phones rendered as plain text.
  - Satisfies: AC14, AC15, AC18, AC21, AC22
  - Note: user decision 2026-10-24 (Q1 a, Q2 a) — `/setup/done` stays reachable after completion while the rest of `/setup/*` redirects. The "Diet stage: …" line uses the diet-stages placeholder `useCurrentStageLabel()` (always `undefined`), so it is omitted until plan 003-C2 replaces the placeholder.
  - Note: mechanical choices — the member form (`features/profile/components/CareTeamMemberForm.tsx`, reused by D2) validates with `CareTeamMemberSchema` and shows inline messages after an attempt. The copy for those messages isn't in the spec or UX, so calm wording was written in `profile/strings.ts`. Role chips reuse `SegmentedControl`; Other stores the typed text as `role`. On step 5: **+ Add another person** saves a valid person (`addCareMember`) and clears the form. **Finish** saves a filled, valid form first (an invalid one blocks with messages; an empty one is ignored), then completes. **Skip for now** completes without saving the form. Both call `storagePersist.request()` once (errors ignored) and go to `/setup/done`. At 20 people the form is hidden and the button is disabled with the max copy. Saved members show as plain text, with no link or call button. Step 5 also has a `setup-care-team` draft (AC20 applies to every step). The day-counter copy lives in `profile/strings.ts` (`counters`) and `dayCountersLine()`, for reuse by D3. The temporary `SetupPending` screens are removed. Step-5 RTL tests are in `SetupDone.test.tsx`.
  - Note: Phase C exit verified 2026-10-24 — every setup-screen RTL suite plus `Welcome.test.tsx` and `onboarding-flow.test.tsx` green; full `npm test` 81 files / 549 tests; `npm run lint`, `lint:copy`, `typecheck`, `build` clean; existing Chromium E2E (mobile-390, mobile-360) 32/32. Spec ACs ticked: AC3–AC8, AC10, AC12, AC13, AC19, AC20, AC23 (AC9 earlier). Still open: AC1/AC2 (Restore + import landing → spec 007), AC11 and the stage part of AC21 (diet-stages placeholder → 003-C2), AC14–AC18 (`/more/care-team`, D2), AC22 (7-tap count, E1).

## Phase D — Profile, care team, Today & Preferences UI
Goal: later editing, Today counters/cards and preference groups · Exit criteria: RTL suites green for ProfileForm,
CareTeamList, DayCounters, TodayProfileCards, TrackingSections, MoreProfileRow; AC24–AC39 checked in spec.

- [x] 002-D1 — `/more/profile` and More row summary
  - Files: `src/features/profile/{index.ts, components/ProfileForm.tsx, components/ProfileForm.test.tsx, components/MoreProfileRow.tsx, components/MoreProfileRow.test.tsx}`, `src/app/modules.ts`
  - Do: one scrolling page with section headings for steps 1, 2, 4 and sticky **Save profile**; same validation; clearing a field removes it; Save → `ProfileService.update` → `/more` + snackbar "Profile saved."; ostomy change message variant; draft `profile-edit`; focus target for Surgery date when opened from the Today card (non-health route state, see Risks); `moreRows` "Your profile" with `profileSummary`.
  - Tests: RTL — validation parity, save path + snackbar, message copy on ostomy change, draft offered on return, summary formats.
  - Satisfies: AC32, AC33, AC34, AC35, AC36
  - Note: AC32 asks for "Check-ins will now ask about …" on the screen, and the plan asks for the "Profile saved." snackbar on `/more`. Both are met by one snackbar on `/more`: "Profile saved." followed by the variant sentence when `ostomy` changed. The text travels as static copy in router state (not the URL or title). `MoreScreen` gained a generic router-state snackbar for this (additive).
  - Note: mechanical choices — `MoreRowContribution` gained an optional `component` (typed `unknown`, React-free) so the "Your profile" row can show its live summary; `MoreScreen` renders it when present. `/more/profile` is registered as a `fullScreen` route (via the core module, `features/profile/routes.tsx`) so its sticky **Save profile** bar isn't covered by the bottom nav. The form reuses the C3–C5 field components and checks; `undefined` clears a field. The draft (`profile-edit`) is offered with "Continue your profile edits from <time>?" [Continue] [Discard] (G-AC6 pattern). The Today-card focus target is router state `{ focus: 'surgeryDate' }` (a field name, no data), which focuses the Surgery date input after the heading. Summary labels and "Mon D" formatting are in `features/profile/components/format.ts`. `MoreCareTeamRow` is exported now and registered in D2.
- [x] 002-D2 — `/more/care-team`
  - Files: `src/features/profile/components/{CareTeamList.tsx, CareTeamList.test.tsx}`
  - Do: cards (name, role label from strings or free text, phone as plain selectable text); + Add person (form from C6); edit; Move up / Move down buttons; Delete → snackbar "Removed <name>. [Undo]" ≥ 10 s; `moreRows` "Care team".
  - Tests: RTL — reorder buttons persist order, undo restores position, no `a[href^="tel:"]` and no call button anywhere.
  - Satisfies: AC14, AC15, AC16, AC17, AC18
  - Note: mechanical choices — add and edit use an inline `CareTeamEditor` (the C6 member form + Save/Cancel) rather than a sheet. Each card has text buttons Edit / Move up / Move down / Delete, whose accessible names include the person ("Move up: Ann"); Move up is disabled on the first card and Move down on the last. Delete uses `removeCareMember` and shows the 001 `Snackbar` "Removed <name>." with Undo (≥ 10 s, pauses on focus). At 20 people **+ Add person** is disabled with the max copy. Empty-state copy was written ("No one added yet. Add the people you may want to reach."). No draft for this inline form (the plan names none). The route is not `fullScreen` (the nav stays). The "Care team" More row (order 20) is registered in the core module. A flaky `document.title` assertion in `Welcome.test.tsx` now waits.
- [x] 002-D3 — Today header counters and setup cards
  - Files: `src/features/profile/components/{DayCounters.tsx, DayCounters.test.tsx, TodayProfileCards.tsx, TodayProfileCards.test.tsx}`, `src/app/modules.ts` (`todayContributions`)
  - Do: header counters from `useDayCounters()` (omitted when unknown/hidden/negative), re-render on `day.rolledOver`; one card at a time from `pendingSetupCard`: surgery-date card (Add → `/more/profile` focused on Surgery date), care-team card, reversal card ("Planned reversal date was <Mon D>. Update your profile?"); Dismiss → `dismissCard`.
  - Tests: RTL with FixedClock — copy for AC24/25 dates, omission cases, prefs off, midnight rollover update; card priority, dismissal persistence, reversal re-shows on date change, no profile mutation from cards.
  - Satisfies: AC24, AC25, AC26, AC28, AC29, AC37, AC38, AC39
  - Note: mechanical choices — `TodayContribution` gained an optional `component` (typed `unknown`, React-free), and the 001 `TodayScreen` now renders the enabled modules' contributions in its `today-header` and `today-cards` slots (the cards section is hidden while it has none). The core module contributes `DayCounters` (header) and `TodayProfileCards` (cards). The card is chosen by `pendingSetupCard` (one at a time; order per A4), reading dismissals live from `meta['ui.dismissedCards']`. Add on the surgery card navigates to `/more/profile` with router state `{ focus: 'surgeryDate' }`; Update on the reversal card goes to `/more/profile`; Dismiss → `ProfileService.dismissCard`. Cards use the calm info style (no warning colour). Counter copy comes from `dayCountersLine()` (C6); the midnight update uses `useToday` + `day.rolledOver`.
- [x] 002-D4 — Preferences: day counters and tracking sections
  - Files: `src/features/settings/components/{DayCounterPrefs.tsx, DayCounterPrefs.test.tsx, TrackingSections.tsx, TrackingSections.test.tsx}`, `src/features/settings/components/Preferences.tsx` (fill 001 slot)
  - Do: "Day counter shows" checkboxes → `settings.dayCounters.*` via `SettingsService.update`; "Tracking sections" switches rendered from optional modules in the registry (Bowel movements, Ostomy output) → `settings.modules[id]`; no data touched.
  - Tests: RTL/service — toggles write settings once; registry `isEnabled` follows; logged data counts unchanged.
  - Satisfies: AC28, AC31
  - Note: mechanical choices — "Day counter shows" uses two checkboxes (56 px rows). "Tracking sections" uses checkbox switches (`role="switch"`) listing every optional, release-flag-on module from the registry that has a label (v1: Ostomy output, Bowel movements; later Exercise/Goals/Reports), never `ai-notes` (its switch is `settings.ai.enabled`, spec 011). Each switch shows the module's effective state (`useEnabledModules`), and a toggle writes `settings.modules[id]` through `SettingsService.update` (one change row). The hint copy was written ("Turning a section off hides it from check-ins. Entries you already logged stay and are still exported."). The 001 `preferences-day-counters` slot was replaced by the two sections; the linking-window slot (005) stays.
  - Note: Phase D exit verified 2026-10-24 — RTL suites ProfileForm, CareTeamList, DayCounters, TodayProfileCards, TrackingSections, DayCounterPrefs, MoreProfileRow green; full `npm test` 88 files / 591 tests; `npm run lint`, `lint:copy`, `typecheck`, `build` clean; existing Chromium E2E 32/32. Spec ACs ticked: AC14–AC18, AC24–AC29, AC32–AC39. AC31 stays open: the registry and the switches are verified, but "the check-in sections follow" and "still exported" need spec 006 (check-in) and 007 (export).

## Phase E — E2E & docs
Goal: end-to-end onboarding proof on a phone viewport; docs current · Exit criteria: `npm run ci` green;
all AC1–AC39 checked in spec; G-AC3/G-AC11 route lists include onboarding/profile routes.

- [x] 002-E1 — E2E onboarding, privacy URLs and a11y routes
  - Files: `test/e2e/onboarding.spec.ts`, `test/e2e/privacy-urls.spec.ts`, `test/e2e/a11y.spec.ts`
  - Do: skip-all path counted via a click log = 7 taps (Get started, 5 × Skip, Go to Today); typical path with dates → Today shows counters; reload after step 2 resumes at step 3 with values kept; `navigator.storage.persist` spy called once; `/welcome`, `/setup/*`, `/more/profile`, `/more/care-team` added to URL/title privacy and axe route lists.
  - Tests: E2E (mobile-390, mobile-360).
  - Satisfies: AC20, AC21, AC22, AC23
  - Note: `test/e2e/privacy-urls.spec.ts` and `test/e2e/a11y.spec.ts` didn't exist yet (001 shipped no G-AC3/G-AC11 specs), so they were created with the 001 shell routes plus the 002 routes (`/welcome`, `/setup/*`, `/setup/done`, `/more/profile`, `/more/care-team`). Route lists and the allowed URL pattern live in `test/e2e/helpers.ts`. The a11y spec runs axe (serious/critical = fail) at both viewports; the G-AC11 bounding-box target-size check and G-AC13 text scaling aren't in this task's Do and were not added. The privacy spec types synthetic values through the whole flow and asserts that no URL or title contains them (no query/fragment either); the Today-card focus target travels in router state.
  - Note: onboarding spec — the 7 taps are counted with a capture-phase listener for trusted clicks; `navigator.storage.persist` is replaced by a counting stub via `addInitScript`; the typical path uses `page.clock.setFixedTime` with `timezoneId: 'America/Chicago'` to assert "Day 12 since surgery · Day 7 at home". The `completeOnboarding` E2E helper now writes the spec 002 profile shape (lists, a synthetic contact, a surgery date) so shell specs don't hit setup cards.
  - Note: environment — only the Chromium projects (`mobile-390`, `mobile-360`) were run (WebKit unavailable here; user-approved). Full Chromium suite 98 passed (the network-guard self-test is an expected failure, marked `test.fail()`).
- [x] 002-E2 — Docs and status
  - Files: `docs/USER_GUIDE.md` (first-run, profile, care team, day counters, tracking sections), `docs/platform/DATA_MODEL.md` (confirm §3.1/§3.2/§3.13 match), `docs/platform/SCHEMA_HISTORY.md` (note: no version bump, `settings.dayCounters` non-indexed), `docs/ux/000-app-ui.md` deltas list for UX owner (AC6 blocking future date, Tracking sections, care-team card, "Day 0 at home"), `docs/ROADMAP.md`
  - Do: document user-visible behaviour and the deltas the spec asks UX to absorb.
  - Tests: — (docs)
  - Satisfies: Definition of Done item 5
  - Note: USER_GUIDE gains first-time setup, day counters, Today reminders, Your profile, Care team and the two new Preferences groups. DATA_MODEL §3.1/§3.2/§3.13 were checked against the Zod schemas and meta key types and match (a confirmation line was added). SCHEMA_HISTORY records spec 002 (no Dexie bump, `exportVersion` 1, non-indexed `settings.dayCounters`, new meta keys, new golden fixtures). The UX doc has a new §11.1 delta list for the UX owner (spec deltas plus build-time ones: full-screen `/more/profile`, combined save snackbar, draft-offer copy, inline care-team editor, member-form messages, the temporary skip-only stage step, hidden Restore). ROADMAP 002 → In review.
  - Note: Phase E exit, 2026-10-24 — `npm run ci` as a whole can't pass here because its `test:e2e` step includes the WebKit projects (unavailable; user-approved to run on the Mac). Its other steps were run individually and are green: lint, lint:copy, typecheck, `npm test` (88 files / 591 tests), build, and Chromium E2E (98 passed). Not every AC1–AC39 is checked: AC1/AC2 (spec 007 import), AC11 and the stage part of AC21 (003-C2 placeholder), and AC31 (check-in 006 / export 007) stay open. G-AC3/G-AC11 route lists now include the onboarding and profile routes.

## AC coverage
| AC | Task(s) |
|---|---|
| AC1 | 002-C2 |
| AC2 | 002-B2, 002-C2 |
| AC3 | 002-A2, 002-C3 |
| AC4 | 002-A1, 002-C3 |
| AC5 | 002-A4, 002-C3 |
| AC6 | 002-A4, 002-C3 |
| AC7 | 002-B1, 002-B2, 002-C3 |
| AC8 | 002-A1, 002-C4 |
| AC9 | 002-A1, 002-B2, 002-C4 |
| AC10 | 002-A4, 002-C4 |
| AC11 | 002-C4 |
| AC12 | 002-A2, 002-C5 |
| AC13 | 002-A1, 002-A2, 002-C5 |
| AC14 | 002-A1, 002-B4, 002-C6, 002-D2 |
| AC15 | 002-A1, 002-B4, 002-C6, 002-D2 |
| AC16 | 002-B4, 002-D2 |
| AC17 | 002-B4, 002-D2 |
| AC18 | 002-C6, 002-D2 |
| AC19 | 002-C2 |
| AC20 | 002-B1, 002-B2, 002-C2, 002-E1 |
| AC21 | 002-B2, 002-C6, 002-E1 |
| AC22 | 002-C6, 002-E1 |
| AC23 | 002-C2, 002-E1 |
| AC24 | 002-A3, 002-D3 |
| AC25 | 002-A3, 002-D3 |
| AC26 | 002-A3, 002-D3 |
| AC27 | 002-A3, 002-C1 |
| AC28 | 002-A1, 002-A3, 002-D3, 002-D4 |
| AC29 | 002-C1, 002-D3 |
| AC30 | 002-B5 |
| AC31 | 002-B5, 002-D4 |
| AC32 | 002-B3, 002-D1 |
| AC33 | 002-B3, 002-D1 |
| AC34 | 002-B3, 002-D1 |
| AC35 | 002-D1 |
| AC36 | 002-A4, 002-D1 |
| AC37 | 002-A4, 002-B3, 002-D3 |
| AC38 | 002-A4, 002-B3, 002-D3 |
| AC39 | 002-A4, 002-B3, 002-D3 |

## Risks & mitigations
| Risk | Mitigation |
|---|---|
| **Spec gap — onboarding step 3 bookkeeping:** AC20 needs `meta.onboardingStep = 3` after the stage step, but `saveSetupStep` accepts only `'surgery'|'ostomy'|'constraints'|'careTeam'` and `setInitialStage` (003) doesn't touch meta. | Plan records step 3 through `ProfileService` (`saveSetupStep('stage', {})` with an empty patch, or a `markSetupStep(3)` helper) on both Next and Skip; confirm signature with spec owner before 002-B2 merges. |
| **Spec gap — "Restore from a backup" before 007 exists:** AC1 requires the button to route to the 007 import; 007 ships later in v1. | Button rendered from the data-transfer module's route contribution; AC1/AC2 UI checks completed when 007 lands (v1 release gate requires 001–007 anyway); `ensureOnboardingCompletedAfterImport` is tested now at service level. |
| **Spec gap — Today card "Add" focusing Surgery date:** no mechanism defined; URLs must not carry health data. | Use router state / a non-health query flag (`focus=surgeryDate` is a field name, not data); verify in privacy-urls E2E. |
| Dependency on 003 for AC11 and the done-screen stage line. | Build against the `features/diet-stages` index contract with a stub `DietStageService`; final AC11 check after 003-B2/003-C2 merge. Coordinate with 003 on who creates `domain/dates/day-diff.ts` (shared). |
| Shared files with other plans (`domain/text/normalize.ts` with 004; `app/modules.ts`, `Preferences.tsx` with 001/005). | "Create if absent" for `normalize.ts`; small, additive edits to registry/preferences slots; rebase before merge. |
| Open questions OQ-002-2 (future surgery date), -3 ("Day 0 at home"), -4 (clearing overrides), -6 (constraint matching), -7 (`tel:`). | Implement spec's proposed resolutions; copy lives in `strings.ts` so changes are string-only. |
| DST/time-zone bugs in counters. | `calendarDaysBetween` on LocalDate strings only; DST and travel cases in 002-A3. |

## Rollback / data safety
- No Dexie version bump and no export-format change; `settings.dayCounters` is a non-indexed field with a schema
  default, so older envelopes and rows parse unchanged.
- All profile writes go through the base repository (change rows, `updatedAt`), so a buggy build can be rolled back by
  redeploying the previous static build without data loss. Caveat: settings schemas are strict, so a 001-only build
  would reject a `settings` row containing `dayCounters` — 001 and 002 must both land before the v1 release, and no
  user-facing build ships between them.
- Care-team delete and ostomy-override clearing are undoable/reversible from the UI (Undo snackbar; re-toggle in
  Preferences). The profile itself can only be deleted via "Delete all my data" (007).
- Export (007) is the user's backup path; v1 is not released until 007 is done.

## Verification
- `npm run lint && npm run lint:copy && npm run typecheck && npm test && npm run build && npm run test:e2e`.
- Focused: `npx vitest run src/domain/profile src/domain/dates src/application/services/profile-service`.
- Phone checks (installed PWA): fresh install → welcome → skip all in 7 taps → Today with no counters and the
  surgery-date card; add surgery/discharge dates in `/more/profile` → counters appear; leave mid-setup and reopen →
  resumes at next step; add/move/delete a care-team member with Undo; switch ostomy ileostomy → none → message shown and
  Preferences Tracking sections flip; airplane mode → all of the above still work; phones are not tappable links.

## Done checklist
- [ ] Acceptance criteria AC1–AC39 in docs/specs/002-patient-profile.md are met and checked off.
  - Note: 34 of 39 checked. Open: AC1, AC2 (need spec 007's import flow), AC11 and AC21 (stage step/line wait for 003-C2 to replace the diet-stages placeholder), AC31 (check-in sections and export follow with 006/007).
- [x] Tests per `testing.md` pass; `npm run lint && npm run typecheck && npm test` clean (plus `lint:copy`, E2E).
  - Note: verified 2026-10-24 — lint, lint:copy, typecheck, `npm test` 591/591, build, Chromium E2E (mobile-390, mobile-360) 98 passed. WebKit projects not run here (unavailable; user-approved to run on the Mac).
- [ ] `code-reviewer` run with no open blocking findings.
  - Note: review stage, not run in this build task.
- [ ] `regression-impact-analyzer` run (touches `domain/`, settings schema, shared `ui/` slots).
  - Note: review stage, not run in this build task.
- [x] Docs updated (`docs/USER_GUIDE.md` first-run/profile/care team; `docs/platform/` DATA_MODEL + SCHEMA_HISTORY notes).
- [x] Roadmap status updated in `docs/ROADMAP.md`.
  - Note: 002 set to In review (→ Done after review and the open ACs).
