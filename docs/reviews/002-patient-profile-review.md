# Code review — 002 Patient profile

Date: 2026-10-24 · Reviewer: `code-reviewer` skill · Scope: `git diff main...HEAD` on `feat/002-patient-profile`
(130 files, +6,602 / −179; 26 commits, phases 0 and A–E) · Intent: `docs/specs/002-patient-profile.md`,
`docs/plans/002-patient-profile-plan.md` · Criteria: `.claude/rules/*.md`

Each finding below was checked against the code. Findings SF-1 and SF-2 were also reproduced with throwaway Vitest
cases (written against `createTestServices`, then deleted and not committed).

Out of scope by agreement:
- The diet-stages placeholders (`StagePicker`, `useSetInitialStage`, `useCurrentStageLabel`) were approved by the user
  and are replaced by plan 003-C2.
- AC1, AC2, AC11, the stage line of AC21, and AC31 are intentionally still open.

## Verdict: Approve with nits

There are no blocking findings. The profile is written only through `ProfileService`. Every write is validated
(strict Zod schema with cross-field rules, plus clock-dependent checks) and uses one transaction with one change row.
Events are emitted after commit and carry no payload. The ostomy change clears the module overrides in the same
transaction (AC32). Day counters use pure calendar-day arithmetic, and the DST, leap-day and travel cases are tested.
Phones are plain text. URLs and titles stay generic (E2E `privacy-urls`), and the onboarding routes pass axe. The two
service-level defects below (SF-1, SF-2) were reproduced, but each needs an unusual timing or a time-zone change. They
should be fixed before 003 adds more profile-adjacent writes.

### Check results
| Check | Result |
|---|---|
| `npm ci` | OK (npm audit reports 3 dev-dependency advisories, not triaged here) |
| `npm run lint` (ESLint + boundary fixtures) | Pass — 0 warnings; 20/20 boundary tests |
| `npm run lint:copy` | Pass — 18 `strings.ts` files scanned, including onboarding and profile |
| `npm run typecheck` | Pass |
| `npm test` | Pass — 88 files, 591 tests |
| `npm run build` | Pass — `check-dist` OK, 23 hashed assets (onboarding and profile screens are lazy chunks) |
| `npx playwright test --project=mobile-390 --project=mobile-360` (Chromium) | Pass — 98/98 (the `test.fail()` network-guard self-test counts as an expected failure) |

### Blocking
None.

### Should fix
1. **[src/application/services/profile-service.ts:181-191; also :124-127, :139-141, :155-158] The service reads the
   profile *outside* the transaction and writes it inside, so concurrent writes lose updates.** `writeCareTeam`,
   `saveSetupStep`, `completeOnboarding` and `update` all call `profile.get()` and build the candidate before
   `uow.run`. Two overlapping writes each start from the same snapshot, and the second overwrites the first.
   **Failure (reproduced):** with care team `[A, B]`, running `removeCareMember(A)` and `removeCareMember(B)`
   concurrently leaves `[A]`. A deleted contact comes back, and the Undo snackbar only covers B. In the UI, the
   CareTeamList actions are fire-and-forget (`void action()`), so a fast double tap on Move, or an Undo that overlaps
   an edit save, can drop one change (an edit can be lost).
   **Fix:** read `current` *inside* `uow.run`, as `SettingsService.update` already does, and build or validate the
   candidate there. Add a concurrency test like the one above.
2. **[src/application/services/profile-service.ts:102-106] `candidate()` re-checks `surgeryDate ≤ today` on *every*
   profile write, including writes that don't touch the date.**
   **Failure (reproduced):** in Pacific/Auckland, set the surgery date to today (2026-10-25). Then the device zone
   changes to America/Los_Angeles (still 2026-10-24). `addCareMember` now rejects with
   `profile.surgeryDate.afterToday`. The UI shows the generic "Couldn't save just now" banner on every retry, and the
   same happens to `completeOnboarding` and to constraint and care-team edits, until the local date catches up. This
   hits AC27's own travel scenario.
   **Fix:** run the clock-dependent checks only when `surgeryDate` is in the patch (or has changed). Keep the static
   cross-field rules on every write.
3. **[src/app/shell/TodayScreen.tsx:21-22] The Today date line goes stale across midnight while the counters
   update.** The date is computed during render from `clock.now()`, but `TodayScreen` never re-renders on
   `day.rolledOver`. Only the `DayCounters` child does, through `useToday()`.
   **Failure:** open the app on Oct 24, background it overnight, and bring it back on Oct 25. The header reads
   "Saturday, October 24", while the counter line under it moves to the next day (AC29 scenario).
   **Fix:** derive the header date from `useToday()`.
4. **[src/features/profile/components/SurgeryFields.tsx:94-99] A procedure can't be cleared once chosen.**
   `procedureType` is optional, and the spec says "clearing a field in `/more/profile` removes it". But
   `SegmentedControl` has no deselect, and there is no Clear button. A mistaken pick during setup can only be changed,
   never removed. The procedure list also has 6 options, while `SegmentedControl` is documented for ≤ 4.
   **Fix:** add a Clear action (as `ScalePicker` has), or use a chip group that supports deselecting.

### Nits
- [src/features/profile/components/CareTeamList.tsx:78] `key={removed.name}`: removing two people with the same name
  within 10 s reuses the Snackbar instance, so its timer is not restarted. The second "Removed … [Undo]" can then
  disappear in under 10 s (UX rule: at least 10 s). Key the snackbar by member id, or by a counter.
- [src/features/settings/components/MoreScreen.tsx:53] The "Profile saved." snackbar is carried in history state and
  cleared only on dismiss. Navigating away within 10 s and pressing Back replays it.
- [src/domain/schemas/patient-profile.ts:388-393, src/domain/profile/setup-cards.ts:36] `ostomyTemporary: true` and
  `plannedReversalDate` are accepted when `ostomy` is *absent* (only `'none'` is rejected), and the reversal card then
  shows, because `undefined !== 'none'`. The UI can't produce this, but an import (007) could. Consider requiring
  `ostomy ∈ {colostomy, ileostomy}` for those fields.
- [src/features/settings/components/TrackingSections.tsx:193-196, DayCounterPrefs.tsx:230-233] Each patch is built
  from the last live-query snapshot (`{...settings.modules, [id]: on}`). Two switches toggled before the first commit
  lands lose one change. This is the same pattern as the 001 unit selectors. `SettingsService` could accept per-key
  patches and merge them inside its transaction.
- [src/features/onboarding/components/SetupLayout.tsx:259-261] The Back label renders as "‹ Back", and screen readers
  announce the "‹". Wrap it in `aria-hidden`.
- [src/app/shell/TodayScreen.tsx] `aria-label="Today cards"` is a hard-coded English string (from 001). The section
  is now shown whenever a card contribution exists, even if `TodayProfileCards` renders nothing.

### What's good
- **Data model:** the strict `PatientProfileSchema` uses `superRefine` for the cross-field rules. `normalizeProfileFields`
  removes fields that no longer apply (AC9). Clearing a field removes the key (`withoutUndefined`). The singleton id
  is enforced. New meta keys are typed and validated (`assertValid`). `settings.dayCounters` has a schema default, so
  older rows and envelopes parse. New golden exports `v1-profile-partial.json` and `v1-profile-full.json` were added.
- **Transactions and events:** the ostomy override clearing and the profile write share one transaction, and the test
  asserts the change rows share `at`. Empty skips write no profile version but still advance `meta.onboardingStep`.
  `profile.updated` carries no payload.
- **Privacy and safety:** no `tel:` link or call button (tested). Router state holds static copy only. Copy-lint
  passes on all new strings. The welcome and disclaimer wording is non-advisory.
- **UX and a11y:** every step is skippable, the 7-tap path is E2E-counted, and Back is prefilled. Each step has its
  own draft, deleted on Next or Skip. `useDraft.loaded` prevents a form from mounting before its draft is read. Move
  up and Move down are buttons with member-specific labels. Undo restores the original position. Inline errors are
  linked with `aria-describedby`. Next is disabled only with a visible reason.
- **001 follow-ups in use:** routes come from the registry and are gated at runtime (no router rebuild on module
  toggles). `UnitOfWork` adds `changes` automatically.
- **Tests:** the domain units cover DST, leap day and travel. The service suites cover limits, order, undo, overrides
  and the import hook. RTL suites exist for every screen, plus E2E for onboarding, resume, privacy URLs and a11y.

## Follow-up (2026-10-24)
The 4 "Should fix" items were fixed on `feat/002-patient-profile` (user decision, as for 001), one commit each. These
are defect fixes only: the nits were not touched. Each fix started with a test that failed first.

| # | Item | Commit | Status |
|---|---|---|---|
| 1 | Profile read outside the transaction (lost updates) | `6811ddc` | Fixed: `saveSetupStep`, `completeOnboarding`, `update`, care-team writes and `ensureOnboardingCompletedAfterImport` read the profile inside `uow.run`, and validation errors abort that transaction. New concurrency tests: two overlapping removals, edit + move, setup step + update |
| 2 | `surgeryDate ≤ today` re-checked on unrelated writes | `f1e4c59` | Fixed: the after-today check runs only when the surgery date is entered or changed (different from the stored value), so AC6 is unchanged for new dates. Date-order rules run on every write. Travel test: Auckland → Los Angeles, with care-team, constraint, update and completion writes |
| 3 | Today header date stale across midnight | `2a48dcf` | Fixed: the date line is derived from `useToday()` (formatted as a calendar date), so it moves with the counters on `day.rolledOver` |
| 4 | Procedure can't be cleared | `d7da806` | Fixed: `SurgeryFields` shows **Clear** (accessible name "Clear procedure") once a procedure is chosen, in setup and on `/more/profile`. It also clears an Other name, and saving removes the stored field. `SegmentedControl` was not changed |

Also `d367419` (test only): the privacy E2E clicked the first "Add" button, which raced the Today card's render and
could hit the bottom nav's Add. The click is now scoped to the card.

Re-run after the fixes: `npm run lint` pass · `npm run lint:copy` pass · `npm run typecheck` pass · `npm test` 89 files /
602 tests pass · `npm run build` pass (check-dist OK) · Chromium E2E (`mobile-390` + `mobile-360`) 98 passed, twice in a
row (the network-guard self-test is an expected failure). WebKit not run here (user-approved).
