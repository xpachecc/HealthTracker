# Regression impact — 002 Patient profile

Date: 2026-10-24 · Analyzer: `regression-impact-analyzer` skill · Scope: `git diff --name-only main...HEAD`
(130 files) · Companion review: [002-patient-profile-review.md](002-patient-profile-review.md)

## Change summary
Spec 002 adds the first real user entity (`PatientProfile` with an embedded care team), `ProfileService`, the
first-run flow (`/welcome`, `/setup/*`), `/more/profile`, `/more/care-team`, day counters, Today profile cards, and
the Preferences sections "Day counter shows" and "Tracking sections".

It changes shared code that 001 created:

| Shared surface | Change in 002 |
|---|---|
| `domain/schemas/patient-profile.ts` | Stub replaced by the full strict schema plus `superRefine` rules |
| `domain/schemas/settings.ts` | `+dayCounters` (defaults to `{true, true}`) |
| `repositories/types.ts` | `ProfileRepository`; typed `MetaStore` / `MetaValueMap` with `onboardingStep` and `ui.dismissedCards` |
| `repositories/dexie/meta-repository.ts` | Validates the new keys on write |
| `application/modules/types.ts` | `MoreRowContribution.component?` and `TodayContribution.component?` (typed `unknown`) |
| `app/modules.ts` | `core` contributes the onboarding and profile routes, two More rows, and two Today slots; `ostomy` and `bowel` get profile-derived defaults |
| `app/shell/FirstRunGuard.tsx` | Resume logic (`meta.onboardingStep`); completed setup redirects `/welcome` and `/setup/*` to `/today`, except `/setup/done`. `app/shell` now imports `features/onboarding` |
| `app/shell/TodayScreen.tsx` | Renders the `today-header` and `today-cards` slots from the registry |
| `features/settings/components/MoreScreen.tsx` | Rows that bring their own component; a history-state snackbar |
| `features/_shared` | `useDraft` gains `loaded`; new shared `useToday()` hook |
| `features/diet-stages/index.ts` | Placeholder exports (user-approved), replaced by 003-C2 |

There is no Dexie version bump. `exportVersion` stays 1.

## Impact map
| Changed | Dependents | Feature | Risk | Failure mode | Covered by test? |
|---|---|---|---|---|---|
| `application/services/profile-service.ts` (read outside the transaction) | CareTeamList, setup steps 1–5, ProfileForm, Today cards (dismiss); 007 import hook; 011 constraints source | profile, onboarding | **Med** | Lost updates when writes overlap (review SF-1, reproduced). Every write re-checks `surgeryDate ≤ today`, so writes fail after travelling west on surgery day (SF-2, reproduced). | Service suites (591 tests). No concurrency or travel-write test. |
| `domain/schemas/patient-profile.ts` | ProfileRepository, ProfileService, every profile form, `ExportEnvelopeV1Schema.tables.profile`, 007 import and CSV `profile.csv`, 011 `StageCheckInput.constraints` | profile, export/import, ai-notes | Med | The schema is strict, so any new profile field after v1 ships needs a `.default()` or an upgrade, otherwise old exports fail (001 SF-5 policy). Constraint entries mix suggestion codes (`lactose`) and free text, so 004 matching and 011 payloads must map codes to labels. 011 caps constraints at 20 items of ≤ 60 chars, while the profile allows 50 per list, so 011 must truncate deterministically. `ostomyTemporary` and the reversal date are accepted without an `ostomy` value (review nit). | `patient-profile.schema.test.ts`; golden `v1-profile-partial.json` and `v1-profile-full.json` |
| `domain/schemas/settings.ts` `dayCounters` | Preferences, DayCounters, `/setup/done`; export `settings` | settings, export | Low | Has a default, so older rows and `v1-minimal.json` still parse | `settings.test.ts`, envelope-builder test |
| Registry defaults `ostomy`/`bowel` + override clearing (AC32) | **006** check-in sections (ostomy output vs BM/Bristol/gas); 010 reports per section; TrackingSections | daily-health, reports | Med | 006 must contribute its sections through `checkInSections` on the `ostomy` and `bowel` modules, not by checking `profile.ostomy` directly. The `ostomy` field changing clears the user's overrides (OQ-002-4, accepted). Tracking switches use the last snapshot, so fast toggles can lose one (nit). | `ostomy-bowel-defaults.test.ts`, `TrackingSections.test.tsx`; AC31 is open until 006 and 007 |
| `TrackingSections` (lists optional, flag-on modules that have a label) | **008** exercise, **009** goals, **010** reports (labels already in `settings/strings.ts`) | settings | Low–Med | When a release flag turns on, that module automatically gets a switch, defaulting to on. Each spec must confirm a switch is wanted and that turning it off hides its nav, routes and segments. | RTL test with flags |
| `FirstRunGuard` (resume + completed redirects) | Every route; 007 restore landing; 007 "Delete all my data" → `/welcome` | navigation | Med | Resume depends on `meta.onboardingStep`, which is **not exported**. After a restore of a profile without `onboardingCompletedAt`, the guard sends the user to `/setup/surgery` unless 007 calls `ensureOnboardingCompletedAfterImport()`. **Spec conflict:** 002 AC2 lands a profile-less import on `/setup/surgery`, while 007 (line 107) says `/welcome`. Resolve before 007. | `router.test.tsx`, `onboarding-flow.test.tsx`, E2E onboarding resume |
| `features/diet-stages` placeholders + `SetupStage` | **003-C2** must keep the exact exports `StagePicker(props: {value, onChange, currentCode?})`, `useSetInitialStage(): SetInitialStage \| undefined`, `useCurrentStageLabel()` | diet stages, onboarding | **Med** | Step 3 runs `setInitialStage(code, since)` and then `saveSetupStep('stage', {})` as **two transactions**. If the second fails, the stage entry exists, and 003 AC4 ("Given no live stage entries") makes the retry fail. The user is stuck on step 3 except by Skip. 003 should make `setInitialStage` idempotent for the same code and date, or offer one service call that records the step too. | `SetupStage.test.tsx` with stub picker and service |
| `useToday()` (`features/_shared`) | DayCounters, Today cards, setup forms; future 004/005/006/008 default dates; 009 "today" | all day-based UI | Med | Refreshes only on `day.rolledOver`, which fires on `visibilitychange`. A screen left open across midnight keeps yesterday. TodayScreen's own date line doesn't use it (review SF-3). Later forms should take "today" from this hook, not `clock.now()`. | `useDayCounters.test.tsx`, `DayCounters.test.tsx` (rollover) |
| `useDraft` `loaded` | Every later form (004 meal, 005 reaction, 006 check-in, 008, 009) | all forms | Low | This is an additive field. The pattern ("don't mount the form until `loaded`") is now the convention, and 004+ should follow it so a draft isn't overwritten by initial values. | `useDraft.test.tsx` |
| `TodayContribution.component` / `MoreRowContribution.component` | 003 stage badge, 004 meal timeline cards, 005/006 red-flag notices, 007 "Your data" row, 009 goals cards | Today, More | Low | Typed `unknown` and cast at render time, so a wrong export only fails when rendered. Slot names are free strings (`today-header`, `today-cards`), so a typo silently drops the card. Consider a string-literal union for slot names. | RTL for Today and More |
| `MetaStore` / `MetaValueMap` (+`assertValid`) | 003+ any new meta key; 007 delete-all and replace import | infra | Low | Each new meta key must be added to `MetaValueMap`. `ui.dismissedCards` and `onboardingStep` are not exported, so dismissed cards reappear after a restore (accepted). | `meta-repository.test.ts` |
| `features/profile` public index (fields, editors, `LocalDateField`, `TextField`) | onboarding (uses them), 003 "Since" date (`LocalDateField`), 005/006 forms may reuse `TextField` | forms | Low | General-purpose inputs live inside a feature. Before a third feature needs them, consider moving `LocalDateField` and `TextField` to `ui/`. | RTL via consumers |
| `domain/text/normalize.ts`, `domain/dates/day-diff.ts` | 004 `Food.nameKey`, 005 `CustomSymptom.nameKey`, 009 streak and day math, 010 trends | foods, symptoms, goals | Med | These are now canonical: changing `normalize` changes dedupe and `nameKey` for stored rows, and needs a migration (`nameKey` is indexed). | `normalize.test.ts`, `day-diff.test.ts` (DST, leap day, travel) |

## Data impact
- **Existing user data affected?** No released data yet. The `profile` stub (001) was never written in production.
- **Migration needed?** No. There is no index change and no Dexie bump. The profile stub became the full schema
  before v1 shipped (OQ-002-1). `settings.dayCounters` is a non-indexed addition with a default.
- **Export format changed?** The shape of `tables.profile` and `tables.settings` is now final for `exportVersion 1`.
  New golden files (`v1-profile-partial.json`, `v1-profile-full.json`) must import forever. `meta` keys
  (`onboardingStep`, `ui.dismissedCards`) stay local and are never exported.
- **Permanent contracts introduced:**
  - Procedure codes `lar|colectomy|apr|whipple|hysterectomy|other`.
  - Constraint suggestion codes (9).
  - Care-team role codes `surgeon|oncologist|nurse|dietitian|gp`.
  - Card ids `setup.surgeryDate`, `setup.careTeam`, `reversal:<date>`.
  - Draft form ids `setup-<step>` and `profile-edit`.
  - Meta keys `onboardingStep` and `ui.dismissedCards`.

## Required before merge
None of these block merging 002. Each must be done before the spec in brackets:
- **Before 003:**
  - Move the profile reads inside the transaction (SF-1) and limit the `surgeryDate ≤ today` check to writes that
    change the date (SF-2). Add a concurrent-write test and a travel test.
  - Make `setInitialStage` plus the step-3 bookkeeping safe to retry.
  - Keep the placeholder export signatures.
- **Before 006:** contribute check-in sections via `checkInSections` on `ostomy`/`bowel`, then close AC31 with 007's
  export check.
- **Before 007:**
  - Resolve where a profile-less import lands (002 AC2 says `/setup/surgery`, 007 says `/welcome`).
  - Call `ensureOnboardingCompletedAfterImport()`.
  - Reject or normalise `ostomyTemporary`/`plannedReversalDate` without an `ostomy` value in imported profiles.
  - Round-trip both v1 profile goldens.
- **Before 011:** map constraint codes to labels, and decide how to truncate to 20 constraints.
- **Manual checks on a device:**
  - Run full onboarding with VoiceOver and TalkBack: the "Step n of 5" announcement, Back, and Next disabled with its
    reason.
  - Check the native date pickers on iOS and Android (`max` = today).
  - Phone fields bring up the tel keypad, and phones are selectable as text, not links.
  - Leave the app overnight and bring it back: check the counters and the Today date line (SF-3).
  - With an ileostomy saved, change it to none in `/more/profile` and confirm Tracking sections follow.

## Recommended regression run
```
npm ci
npm run lint && npm run lint:copy && npm run typecheck
npm test                     # 88 files / 591 tests at 002
npm run build
REQUIRE_DIST=1 npx vitest run scripts/check-sw.test.ts scripts/check-csp.test.ts scripts/check-bundle-urls.test.ts
PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers npx playwright test --project=mobile-390 --project=mobile-360
```
Targeted subsets:
- Profile and registry: `npx vitest run src/application src/domain/profile src/domain/dates src/domain/schemas src/repositories`.
- First-run and shell: `npx vitest run src/features/onboarding src/app/router.test.tsx src/app/shell`.
- Profile, More and Preferences UI: `npx vitest run src/features/profile src/features/settings`.

E2E scenarios to keep green:
- Skip-all onboarding in 7 taps.
- Resume after a reload at step 3.
- Full onboarding with entered values, checking that URLs and titles stay generic.
- `/more/profile` save with an ostomy change.
- `/more/care-team`: add, move, remove and Undo.
- axe on the onboarding and profile routes.
- The 001 shell, offline and update specs.

Results at review time (2026-10-24):

| Check | Result |
|---|---|
| lint | Pass |
| lint:copy | Pass |
| typecheck | Pass |
| test | 591/591 pass |
| build | Pass |
| Chromium E2E | 98/98 pass |
