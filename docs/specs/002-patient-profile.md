# 002 — Patient profile (first-run setup, profile & care team, day counters, module defaults)
Status: Draft   ·   Milestone: v1   ·   Updated: 2026-10-24

> Inherits [000](000-application-overview.md) cross-cutting requirements and global ACs. Depends on
> [001](001-project-scaffold.md). Hosts setup step 3, whose behavior is owned by [003](003-diet-stages.md).
> Sources: grill D5, D6, D10, D15; DATA_MODEL §3.1, §3.2, §5; ARCH §5, §12; ADR-0002, 0008, 0013;
> UX §4.2, F1, §6.1, §6.2, §6.12 (`/more/profile`, `/more/care-team`, `/more/preferences`), §11 D-8, D-13.

## Problem
The app must know the patient's scenario — procedure, surgery and discharge dates, ostomy status, diet constraints,
and care team — to show "how far along" they are, ask the right check-in questions (ostomy output vs bowel movements),
feed stage-check notes, and show contacts on the red-flag alert detail (D6, D10, D17). The user has just
come home from hospital and may not have every detail to hand, so setup must be short, skippable, resumable, and
editable later (e.g. after an ostomy reversal).

## Goals / Non-goals
**Goals**
- First-run flow `/welcome` → `/setup/surgery` → `/setup/ostomy` → `/setup/stage` → `/setup/constraints` →
  `/setup/care-team` → `/setup/done` → `/today`; every step skippable, resume-safe, minimum path 7 taps (UX F1).
- `PatientProfile` singleton created and edited through `ProfileService`; `/more/profile` and `/more/care-team` editing.
- "Day N since surgery" / "Day N at home" counters (computed, never stored) on Today and setup done; user can hide either.
- Module defaults derived from the profile (`ostomy` ↔ `bowel`), user overrides in Preferences, reversal handling.
- Gentle, dismissible Today cards for skipped essentials and a reached planned-reversal date.

**Non-goals**
- Diet stage selection logic and content (spec 003; this spec only hosts the step).
- How constraints influence stage notes (spec 004, grill Q5).
- Red-flag prompt content (005/006) — this spec only guarantees care-team data is available.
- Import flow behind "Restore from a backup" (spec 007).
- `tel:` links (D-8: plain text; OQ-000-10).

## User stories & acceptance criteria

### S1 — As a new user, I want a short welcome that explains privacy and limits, so that I trust the app
- [ ] AC1: Given no profile, When the app opens, Then `/welcome` shows the three statements from UX §6.1 ("Everything stays
  on this phone…", "It records — it doesn't give medical advice…", "You can export your data any time.") and buttons
  **Get started** (→ `/setup/surgery`) and **Restore from a backup** (→ spec 007 import; on success → `/today`).
- [ ] AC2: Given a successful restore whose envelope contains a profile without `onboardingCompletedAt`, When import
  completes, Then `onboardingCompletedAt` is set to `clock.now()` and the user lands on `/today`; if the envelope has no
  profile, Then the user lands on `/setup/surgery`.

### S2 — As the patient, I want to enter my surgery details, so that the app shows how far along I am
- [x] AC3: Given `/setup/surgery`, When rendered, Then it shows procedure chips LAR · Colectomy · APR · Whipple ·
  Hysterectomy · Other (codes `lar|colectomy|apr|whipple|hysterectomy|other`), Surgery date and Hospital discharge date
  pickers, progress "Step 1 of 5", **Skip for now** and **Next**; selecting a chip shows its full name in a `meta` line
  (e.g. "Low anterior resection").
- [x] AC4: Given procedure **Other**, When Next is tapped with an empty "Procedure name", Then Next is blocked with
  "Add a procedure name, or choose another option." and nothing is saved; with a name (1–120 chars, trimmed) it saves
  `procedureType:'other', procedureOther`.
- [x] AC5: Given discharge date earlier than surgery date, When Next is tapped, Then it is blocked with "Discharge date is
  usually on or after surgery date. Check the dates?" until fixed or the discharge date is cleared.
- [x] AC6: Given a surgery date after today (in `clock.tz()`), When Next is tapped, Then it is blocked with "Surgery date
  can't be later than today." (DATA_MODEL `surgeryDate ≤ today`; see OQ-002-2).
- [x] AC7: Given valid input or **Skip for now**, When tapped, Then the entered fields (none when skipping) are saved via
  `ProfileService.saveSetupStep('surgery', patch)` — creating the `profile` row `{id:'patient-profile', allergies:[],
  intolerances:[], preferences:[], careTeam:[]}` if absent — and the app navigates to `/setup/ostomy`.

### S3 — As the patient, I want to record my ostomy, so that check-ins ask the right questions
- [x] AC8: Given `/setup/ostomy`, When the user picks No / Colostomy / Ileostomy, Then `ostomy` = `none|colostomy|ileostomy`;
  for colostomy/ileostomy, "Is it temporary?" Yes/No, optional (→ `ostomyTemporary` true/false; unanswered = absent) and, when Yes,
  an optional planned reversal date are shown.
- [x] AC9: Given `ostomy:'none'`, When saved, Then `ostomyTemporary` and `plannedReversalDate` are removed; given
  `ostomyTemporary` not true, Then `plannedReversalDate` is removed.
- [x] AC10: Given a planned reversal date earlier than `surgeryDate`, When Next is tapped, Then it is blocked with
  "Reversal date is usually after surgery date. Check the date?".

### S4 — As the patient, I want to set my current diet stage during setup
- [x] AC11: Given `/setup/stage`, When the user picks a stage and a "Since" date and taps Next, Then
  `DietStageService.setInitialStage` (spec 003 AC4) is called and the app navigates to `/setup/constraints`; Skip
  navigates without creating an entry.

### S5 — As the patient, I want to list foods to watch, so that notes can take them into account
- [x] AC12: Given `/setup/constraints`, When the user taps **+ Add** under Allergies, Intolerances or Preferences, Then a
  text field with suggestion chips (Lactose, Gluten, Spicy food, Caffeine, Alcohol, Peanuts, Shellfish, Vegetarian,
  Vegan) appears; adding creates a removable chip.
- [x] AC13: Given a suggestion chip, When added, Then its code is stored (`lactose, gluten, spicy, caffeine, alcohol,
  peanuts, shellfish, vegetarian, vegan`); free text is stored trimmed (1–60 chars); duplicates (case/diacritic-insensitive)
  within the same list are not added; each list holds ≤ 50 entries (the 51st shows "That's the maximum for this list.").

### S6 — As the patient, I want to add my care team, so that their contacts are at hand
- [x] AC14: Given `/setup/care-team` or `/more/care-team`, When the user adds a person, Then Name (1–80, required), Role
  (chips Surgeon · Oncologist · Nurse · Dietitian · GP · Other; Other reveals a 1–60 char text field) and Phone (required,
  3–30 chars of digits/space/`+()-`, ≥ 3 digits) are validated inline with visible labels; Phone uses `type="tel"`
  `inputmode="tel"` for entry.
- [x] AC15: Given a valid member, When saved, Then it is appended to `careTeam` with a new UUID `id`; ≤ 20 members (the
  21st add is disabled with "You can list up to 20 people.").
- [x] AC16: Given `/more/care-team`, When the user taps Move up / Move down on a card, Then order changes and persists;
  no drag-only reorder exists.
- [x] AC17: Given `/more/care-team`, When the user deletes a person, Then the member disappears, a snackbar "Removed
  <name>. [Undo]" shows ≥ 10 s, and Undo restores the member at the same position.
- [x] AC18: Given any screen that shows care-team phones, When rendered, Then phones are plain selectable text — no
  `tel:` link and no call button.

### S7 — As the patient, I want setup to be forgiving, so that I can finish later
- [x] AC19: Given any setup step, When rendered, Then **Back** returns to the previous step with saved values prefilled,
  and progress dots show "Step n of 5".
- [x] AC20: Given the user leaves the app mid-setup after completing step k, When they reopen it, Then they land on step
  k+1 with earlier answers kept (`meta.onboardingStep = k`); unsaved in-step input is restored from the step's draft.
- [x] AC21: Given step 5, When the user taps **Finish** or **Skip for now**, Then `onboardingCompletedAt = clock.now()` is
  saved and `/setup/done` shows the day counters (if dates known), the current stage (if set) and the backup tip, and
  `storagePersist.request()` (spec 001 AC31) is called once.
- [x] AC22: Given the user skips every step, When counting taps from `/welcome` to `/today`, Then it is 7 (Get started,
  5 × Skip, Go to Today).
- [x] AC23: Given `onboardingCompletedAt` is set, When the user navigates to `/welcome` or `/setup/*`, Then they are
  redirected to `/today`.

### S8 — As the patient, I want to see how many days since surgery and since coming home
- [x] AC24: Given `surgeryDate = 2026-10-12` and today (in `clock.tz()`) `2026-10-24`, When Today renders, Then the header
  shows "Day 12 since surgery"; on `2026-10-12` it shows "Day 0 since surgery".
- [x] AC25: Given `dischargeDate = 2026-10-17` and today `2026-10-24`, When Today renders, Then it shows "Day 7 at home";
  given a discharge date after today, Then the at-home counter is omitted.
- [x] AC26: Given a missing date, When Today renders, Then that counter is omitted (no placeholder text).
- [x] AC27: Given the device crosses a DST change or the user travels to another time zone, When "today" is computed, Then
  it is `localDateOf(clock.now(), clock.tz())` and the counter equals the calendar-day difference of `LocalDate`
  strings (never a 24-h division).
- [x] AC28: Given `/more/preferences` "Day counter shows", When the user unticks "Days since surgery" or "Days at home",
  Then `settings.dayCounters.sinceSurgery|atHome` is false and that counter is hidden on Today and `/setup/done`.
- [x] AC29: Given the app stays open across local midnight, When it becomes visible again, Then the counter updates
  (via `day.rolledOver`) without reload.

### S9 — As the patient, I want check-ins to match my body, so that I'm asked about the right things
- [x] AC30: Given `profile.ostomy ∈ {colostomy, ileostomy}` and no override, When the registry evaluates, Then `ostomy`
  is enabled and `bowel` disabled; given `ostomy:'none'` or no ostomy answer (skipped), Then `bowel` is enabled and `ostomy`
  disabled.
- [ ] AC31: Given `/more/preferences` → "Tracking sections" (rendered from optional modules in the registry), When the user
  toggles Bowel movements or Ostomy output, Then `settings.modules[id]` is set and the check-in sections follow; data
  already logged is unchanged and still exported.
- [x] AC32: Given the user edits `ostomy` in `/more/profile` (e.g. ileostomy → none after reversal), When saved, Then in the
  same transaction `settings.modules.ostomy` and `settings.modules.bowel` overrides are cleared so the new defaults apply,
  and the screen shows "Check-ins will now ask about bowel movements. Past entries stay as they are." (or the ostomy variant).

### S10 — As the patient, I want to edit my profile later
- [x] AC33: Given `/more/profile`, When opened, Then it shows the fields of setup steps 1, 2 and 4 on one scrolling page
  with section headings and a sticky **Save profile** bar; the same validation as AC4–AC6, AC10, AC13 applies.
- [x] AC34: Given valid edits, When Save is tapped, Then `ProfileService.update` writes one `profile` row version (one
  `changes` row), emits `profile.updated` after commit, returns to `/more`, and shows snackbar "Profile saved."
- [x] AC35: Given unsaved edits, When the user leaves and returns, Then the draft (`formId:'profile-edit'`) is offered.
- [x] AC36: Given `/more`, When rendered, Then the "Your profile" row summary reads `<procedure short> · surgery <Mon D> ·
  <no ostomy|colostomy|ileostomy[ (temporary)]>`, omitting unknown parts.

### S11 — As the patient, I want gentle reminders of missing essentials, without nagging
- [x] AC37: Given setup is complete and `surgeryDate` is missing, When Today renders, Then one card "Add your surgery date
  to see day counts." [Add] [Dismiss] appears; Add → `/more/profile` focused on Surgery date; Dismiss hides it permanently
  (`meta['ui.dismissedCards']` contains `setup.surgeryDate`).
- [x] AC38: Given `careTeam` is empty (and AC37's card is not showing), When Today renders, Then one card "Add your care
  team so their numbers are at hand." [Add] [Dismiss] appears with the same dismissal behavior (`setup.careTeam`); at most
  one setup card shows at a time.
- [x] AC39: Given `ostomy ≠ 'none'`, `ostomyTemporary = true`, `plannedReversalDate ≤ today`, When Today renders, Then a card
  "Planned reversal date was <Mon D>. Update your profile?" [Update] [Dismiss] appears; Dismiss stores
  `reversal:<plannedReversalDate>` so a changed date shows the card again; the app never changes the profile itself.

## Data
### PatientProfile (DATA_MODEL §3.1) — table `profile`, id `"patient-profile"`
| Field | Type | Req (this spec) | Validation / notes |
|---|---|---|---|
| `procedureType` | `Procedure` (`lar|colectomy|apr|whipple|hysterectomy|other`) | **optional** (was ✔ — OQ-002-1) | |
| `procedureOther` | string 1–120 | iff `procedureType = other` | refinement |
| `surgeryDate` | `LocalDate` | **optional** (was ✔) | ≤ today (validated against injected clock in the service, not in the static schema) |
| `dischargeDate` | `LocalDate` | **optional** (was ✔) | ≥ `surgeryDate` when both present |
| `ostomy` | `none|colostomy|ileostomy` | **optional** (was ✔); absent = not answered | |
| `ostomyTemporary` | boolean | – | only when `ostomy ≠ none` |
| `plannedReversalDate` | `LocalDate` | – | only when `ostomyTemporary === true`; ≥ `surgeryDate` when both present |
| `allergies`, `intolerances`, `preferences` | string[] ≤ 50, each 1–60 | ✔ (default `[]`) | suggestion codes or trimmed free text; dedupe by `normalize()` |
| `careTeam` | `CareTeamMember[]` ≤ 20 | ✔ (default `[]`) | order = display order |
| `onboardingCompletedAt` | `Instant` | – | set at end of step 5 |
| common fields | DATA_MODEL §1.2 | ✔ | `tz` refreshed on each update |

`CareTeamMember`: `{ id: Uuid; name: string 1–80; role: string 1–60; phone: string 3–30 /^[0-9+()\-\s]+$/ with ≥ 3 digits }`.
`role` holds a preset code (`surgeon|oncologist|nurse|dietitian|gp`) or the user's text when "Other" is chosen; labels for
codes come from `features/profile/strings.ts` (OQ-002-5).

### Settings additions (DATA_MODEL §3.2)
| Field | Type | Default | Notes |
|---|---|---|---|
| `dayCounters` | `{ sinceSurgery: boolean; atHome: boolean }` | `{ true, true }` | new, non-indexed (OQ-000-3) |
| `modules.ostomy`, `modules.bowel` | boolean? | absent | overrides; cleared on ostomy change (AC32) |

### Infrastructure keys (`meta`, not exported)
`onboardingStep: 0–5` (last completed step), `ui.dismissedCards: string[]`.

### Reference (ADR-0013)
`domain/reference/procedures.ts`: codes + `shortKey`/`nameKey` (LAR "Low anterior resection", Colectomy, APR
"Abdominoperineal resection", Whipple "Whipple procedure (pancreaticoduodenectomy)", Hysterectomy, Other).
`domain/reference/constraint-suggestions.ts`: the nine suggestion codes and their list (allergy/intolerance/preference).

### Indexes
None new (singleton read by id).

### Export/migration impact
- No Dexie version bump (no index change). Relaxing required → optional fields happens before v1 ships, so no data
  migration; DATA_MODEL §3.1 must be updated (OQ-002-1). `settings.dayCounters` is a non-indexed addition with a schema
  default, so older envelopes import cleanly.
- `exportVersion` stays 1 (shape fixed before first release). Export includes `profile` and `settings`; CSV
  (spec 007) puts care-team names/roles/phones in the export header (D6).
- Fixtures: `src/test/fixtures/export/v1-profile-partial.json` (skipped steps) and `v1-profile-full.json`.

## Behavior & rules
- **Day counters** (`domain/dates/day-diff.ts`): `calendarDaysBetween(from: LocalDate, to: LocalDate): number` (pure, by
  parsing Y-M-D to a UTC midnight epoch and dividing — no zone involved); `today = localDateOf(clock.now(), clock.tz())`.
  - `daysSinceSurgery = calendarDaysBetween(surgeryDate, today)`; shown when `≥ 0` and `settings.dayCounters.sinceSurgery`.
  - `daysAtHome = calendarDaysBetween(dischargeDate, today)`; shown when `≥ 0` and `settings.dayCounters.atHome`.
  - Copy: "Day {n} since surgery" · "Day {n} at home", joined by " · ". Surgery day is Day 0 (UX D-13).
  - Never stored (DATA_MODEL inv. 9).
- **Setup persistence**: each step's Next/Skip calls `ProfileService.saveSetupStep(step, patch)` which, in one tx,
  upserts `profile` and sets `meta.onboardingStep = max(current, stepIndex)`. Step 3 delegates to `DietStageService`.
  In-step input autosaves to `drafts` (`formId: 'setup-<step>'`) and the draft is deleted on Next/Skip.
- **Resume**: `FirstRunGuard` (001) routes to `/welcome` if no profile row; else to step `onboardingStep + 1` while
  `onboardingCompletedAt` is absent.
- **Clearing a field** in `/more/profile` removes it (e.g. clearing discharge date hides the at-home counter).
- **Normalization** for constraint dedupe uses `domain/text/normalize.ts` (same as `Food.nameKey`).
- **Module defaults** (`ModuleDefinition.defaultEnabled`):
  ```ts
  const hasOstomy = (p?: PatientProfile) => p?.ostomy === 'colostomy' || p?.ostomy === 'ileostomy';
  ostomyModule.defaultEnabled = (p) => hasOstomy(p);
  bowelModule.defaultEnabled  = (p) => !hasOstomy(p);
  // exercise/goals/reports: () => true (behind release flags); ai-notes: () => false (needs key + consent, spec 011)
  ```
- **Ostomy change side-effect** (AC32): only when the `ostomy` value changes; override clearing and profile write share
  one tx (`profile`, `settings`, `changes`).
- **Reversal card** is computed on render from profile + today; never mutates data.
- **Edge cases**: profile edited while offline — no difference; restore over an existing profile — handled by spec 007
  (replace/merge by singleton id); deleting the profile is only possible through "Delete all my data" (007), which returns to
  `/welcome`; DST/travel per AC27.

## UX notes
Screens and copy: UX §6.1 (`/welcome`, `/setup/*`), §6.2 (Today header counters and setup cards), §6.12 (`/more`,
`/more/profile`, `/more/care-team`, `/more/preferences`). Deltas proposed by this spec (UX doc to absorb):
1. AC6 replaces UX's "future surgery date allowed with note" with a blocking message (data-model rule; OQ-002-2).
2. "Tracking sections" group in `/more/preferences` listing optional modules with switches (OQ-000-11).
3. Care-team setup card (AC38) and the "Day 0 at home" wording on discharge day (OQ-002-3).
Radio rows 56 px full-width; chips ≥ 48 px; dates via native pickers; Back always available; nav hidden in setup.

## Safety & privacy
- Profile data is identity-adjacent health data: never in URLs, titles, logs, events (`profile.updated` carries no
  payload), or AI payloads (`StageCheckInput` excludes it; only constraints may be sent in v3 with explicit opt-in — spec 011).
- Care-team phones as plain text; no call affordance (D10, D-8).
- Counters are neutral facts; no comparisons to "typical recovery".
- Welcome disclaimer: "It records — it doesn't give medical advice. Follow your care team's guidance."
- Reference: [`health-data-privacy.md`](../../.claude/rules/health-data-privacy.md).

## Technical Design
- **Layers** (ARCH §3–4): `features/onboarding/` (Welcome, SetupSurgery, SetupOstomy, SetupStage wrapper → `diet-stages`
  index export, SetupConstraints, SetupCareTeam, SetupDone), `features/profile/` (ProfileForm, CareTeamList,
  CareTeamMemberForm, TodayProfileCards, DayCounters, strings.ts), `features/settings/` gains `TrackingSections` and
  `DayCounterPrefs` sections contributed via registry `moreRows`/preferences slots.
- **Domain**: `domain/schemas/patient-profile.ts` (`PatientProfileSchema`, `CareTeamMemberSchema`),
  `domain/reference/procedures.ts`, `domain/reference/constraint-suggestions.ts`, `domain/dates/day-diff.ts`,
  `domain/profile/day-counters.ts` (`dayCounters(profile, today, prefs) → {sinceSurgery?: number; atHome?: number}`),
  `domain/profile/setup-cards.ts` (`pendingSetupCard(profile, dismissed, today) → CardId | undefined`).
- **Repositories**: `ProfileRepository extends SingletonRepository<PatientProfile>`; `SettingsRepository` (001);
  `MetaRepository.get/set` for `onboardingStep`, `ui.dismissedCards`.
- **Application**: `application/services/profile-service.ts`
  ```ts
  interface ProfileService {
    saveSetupStep(step: 'surgery'|'ostomy'|'constraints'|'careTeam', patch: Partial<PatientProfileInput>): Promise<PatientProfile>;
    completeOnboarding(): Promise<void>;                 // sets onboardingCompletedAt, meta.onboardingStep = 5
    update(input: PatientProfileInput): Promise<PatientProfile>;  // validates vs clock (surgeryDate ≤ today), clears module overrides on ostomy change
    addCareMember(m: CareTeamMemberInput): Promise<void>;
    updateCareMember(id: string, m: CareTeamMemberInput): Promise<void>;
    moveCareMember(id: string, dir: 'up'|'down'): Promise<void>;
    removeCareMember(id: string): Promise<{ undo(): Promise<void> }>;
    dismissCard(cardId: string): Promise<void>;
  }
  ```
  All writes: validate (Zod + clock-dependent checks) → `uow.run(['profile','settings','changes','meta'])` → emit
  `profile.updated` (and `settings.updated` when overrides cleared) after commit.
- **Registry**: `ostomy` and `bowel` `ModuleDefinition`s (ARCH §5) with `defaultEnabled` above; `ModuleRegistry.subscribe`
  re-evaluates on `profile.updated`/`settings.updated` (001 AC39).
- **Events**: emits `profile.updated`, `settings.updated`; consumes `day.rolledOver` only indirectly (Today re-renders via
  a `useToday()` hook keyed on the lifecycle date).
- **Reads**: `useProfile()` = `useLiveQuery(() => repos.profile.get())`; `useDayCounters()` combines profile, settings and
  `useToday()`.
- **Import hook**: `TransferService` (007) calls `profileService.ensureOnboardingCompletedAfterImport()` (AC2).

## Test plan
| AC | Level | Test |
|---|---|---|
| AC1, AC2 | RTL + service | `features/onboarding/Welcome.test.tsx`; `profile-service.test.ts` `ensureOnboardingCompletedAfterImport` |
| AC3–AC7 | RTL + service | `SetupSurgery.test.tsx` (chips by role, Other validation, date order, future date with `FixedClock`), `profile-service.test.ts` (row creation defaults, one change row) |
| AC8–AC10 | RTL + domain | `SetupOstomy.test.tsx`; `patient-profile.schema.test.ts` (field removal rules, refinements) |
| AC11 | RTL | `SetupStage.test.tsx` with stub `DietStageService` (behavior tested in 003) |
| AC12, AC13 | RTL + domain | `SetupConstraints.test.tsx`; `normalize.test.ts`; schema max-50 test |
| AC14–AC18 | RTL + service | `CareTeamMemberForm.test.tsx` (labels, phone regex, ≥ 3 digits), `CareTeamList.test.tsx` (move up/down buttons, undo snackbar, no `a[href^="tel:"]`), `profile-service.test.ts` (≤ 20, order) |
| AC19–AC23 | RTL + E2E | `onboarding-flow.test.tsx` (back/prefill, guard redirects), `e2e/onboarding.spec.ts` (skip-all = 7 taps counted via click log; resume after reload at step 3; persist called) |
| AC24–AC27 | Domain unit | `day-diff.test.ts` (Day 0, leap day 2028-02-29, DST transitions in `America/New_York` and `Europe/London`, travel: same instant in `Pacific/Auckland` vs `America/Los_Angeles`), `day-counters.test.ts` (missing dates, future discharge) |
| AC28, AC29 | RTL | `DayCounters.test.tsx` (prefs off; FixedClock advanced past midnight + `day.rolledOver`) |
| AC30 | Unit | `application/modules/ostomy-bowel-defaults.test.ts` (none / colostomy / ileostomy / absent) |
| AC31 | RTL + service | `TrackingSections.test.tsx`; registry re-evaluation |
| AC32 | Service + RTL | `profile-service.test.ts` (overrides cleared in same tx — one tx asserted via change rows sharing `at`; unchanged ostomy keeps overrides), `ProfileForm.test.tsx` message copy |
| AC33–AC36 | RTL + service | `ProfileForm.test.tsx` (validation parity, draft offer), `MoreProfileRow.test.tsx` summary formats |
| AC37–AC39 | Domain + RTL | `setup-cards.test.ts` (priority, dismissal, reversal date change re-shows), `TodayProfileCards.test.tsx` |
| 000 G-AC3/G-AC11 | E2E | onboarding and profile routes included in `privacy-urls.spec.ts` and `a11y.spec.ts` |

## Open questions
| # | Question | Owner | Resolution |
|---|---|---|---|
| OQ-002-1 | DATA_MODEL §3.1 marks `procedureType`, `surgeryDate`, `dischargeDate`, `ostomy` required, but UX F1 makes every step skippable and Today handles missing dates. | Architect | **Architect ruling:** accepted; DATA_MODEL §3.1 updated. |
| OQ-002-2 | `surgeryDate ≤ today` (DATA_MODEL) vs UX §6.1 "future date allowed with a note". | User / UX | Data model wins for data → blocking message (AC6); revisit if pre-surgery use is wanted |
| OQ-002-3 | Copy on discharge day: "Day 0 at home" vs "Home today". | UX | Proposed "Day 0 at home" for consistency with D-13 |
| OQ-002-4 | When `ostomy` changes, clearing user overrides for `ostomy`/`bowel` could undo a deliberate choice (e.g. tracking both). | User | Proposed: clear (matches UX copy "Check-ins will now ask about…"); user can re-toggle |
| OQ-002-5 | Care-team `role` stores preset code or free text in one string field — acceptable vs a `roleCode` + `roleOther` pair? | Architect | **Architect ruling:** single `role` string (preset code or free text). |
| OQ-002-6 | Should constraints be free text at all, or only codes matchable against `Food.tags` (Q5)? | spec 004 | Open — stored as entered; spec 004 defines matching |
| OQ-002-7 | `tel:` link on `/more/care-team` (outside the red-flag prompt)? | User | Open (OQ-000-10); plain text for now |
| OQ-002-8 | **Conflict**: a restore whose file has no profile lands on `/setup/surgery` (AC2) vs `/welcome` (spec 007 AC26). | User | **User decision 2026-11-09:** `/setup/surgery` — AC2 stands; spec 007 AC26 updated (Q-007-6). |
