# 008 — Exercise log with presets
Status: Draft   ·   Milestone: v2   ·   Updated: 2026-10-24

Sources (binding): grill-notes D12, D13, D15, D16 · `docs/ux/000-app-ui.md` §3.5 (`IntensityPicker`, `ScalePicker`),
§4.2, F10, §6.2, §6.8, §6.13 · DATA_MODEL §3.10 · ARCHITECTURE §5, §7, §8, §14 · ADR-0002, ADR-0003, ADR-0008,
ADR-0010, ADR-0013. Related specs: 000 overview, 001 scaffold (module registry, drafts, nav), 005 reactions
(red-flag rules), 006 check-in, 007 export, 009 goals (exercise metrics), 010 reports (active-minutes trend).

## Problem
Gentle movement (walking, PT exercises, breathing work) is part of recovery after lower-abdominal surgery, and the
user wants to see how activity relates to how they feel and to set activity goals (D13). Today there is nowhere to
record it. Logging must be as quick as a meal log because the user is tired and one-handed: a repeat of the last
session should take 3 taps (UX F10).

## Goals / Non-goals
**Goals**
- Manual entry of an exercise session with presets `walk, pt, stretching, stairs, breathing, custom` (D12).
- Required: activity, duration, intensity 1–5. Optional: steps, distance, pain during, pain after, how it felt
  (tags + notes), start time (backdating).
- Repeat-last in ≤ 3 taps; a full session with a new preset in ≤ 5 taps (UX F10).
- Sessions appear in Today, Journal, day detail, and feed goal metrics (009) and trends (010).
- Optional module `exercise` that can be turned off without deleting or hiding data from export (ADR-0002).

**Non-goals**
- Health-app / wearable import (D12; future `HealthDataSource` port, ARCHITECTURE §17).
- Timers, GPS tracking, calorie estimates, exercise recommendations or plans (privacy: no advice).
- Reminders/notifications (D15).

## User stories & acceptance criteria

### S1 — As a recovering patient, I want to log a session with a preset, so that I keep a record of my activity
- [ ] AC1.1: Given the `exercise` module is enabled, When I open the Quick-add sheet, Then an "Exercise" tile is shown
  in the 5th slot and opens `/log/exercise/new`.
- [ ] AC1.2: Given no prior sessions exist, When `/log/exercise/new` opens, Then no activity, duration, or intensity is
  preselected and the Save bar shows the inline reason "Choose an activity".
- [ ] AC1.3: Given I select activity `walk`, duration chip 15, and intensity 3, When I tap "Save exercise", Then one
  `ExerciseSession` is stored with `activity='walk'`, `durationMinutes=15`, `intensity=3`, `source='manual'`,
  `startedAt = now − 15 min` (ms precision, UTC), `tz` = device zone, `localDate` derived from `startedAt` + `tz`,
  and a `changes` row is written in the same transaction.
- [ ] AC1.4: Given I choose "Other" duration, When I enter a value outside 1–600 or a non-integer, Then Save shows the
  inline reason "Enter minutes between 1 and 600" and nothing is stored.
- [ ] AC1.5: Given I select `+ Custom`, When I leave the name empty, Then Save is disabled with "Name this activity";
  When I enter a name of 1–60 characters, Then it is stored in `customActivity` (trimmed) with `activity='custom'`.
- [ ] AC1.6: Given the session is saved, Then I return to the screen I came from, a snackbar "Exercise saved." is
  shown (≥ 10 s), and the screen reader announces "Exercise saved." politely.
- [ ] AC1.7: Given a saved session, Then save-to-snackbar time is < 100 ms on the reference dataset (ARCHITECTURE §14)
  and no network request is made.

### S2 — As a tired user, I want my last session prefilled, so that repeating it takes 3 taps
- [ ] AC2.1: Given my last live session was `walk`, 20 min, intensity 2, When I open `/log/exercise/new`, Then those
  three values are preselected and "When" reads "Ended now · started <now − 20 min>".
- [ ] AC2.2: Given the prefilled form, When I tap Save without changes, Then a new session is created (tap count from
  Today: Add → Exercise → Save = 3).
- [ ] AC2.3: Given my last session was `custom` "Pool walking", When the form opens, Then `+ Custom` is selected with
  "Pool walking" filled, and the custom-name chips show my 3 most recent distinct custom names.
- [ ] AC2.4: Given I change the duration while "When" has not been edited, Then `startedAt` is recomputed as
  now − new duration; Given I edited "When", Then changing duration does not change `startedAt`.

### S3 — As a patient tracking recovery, I want to record optional details, so that I can see how activity felt
- [ ] AC3.1: Given "More details" is expanded, When I enter steps `2500`, Then `steps=2500` is stored; values must be
  integers 0–100,000, otherwise inline reason "Enter steps between 0 and 100,000".
- [ ] AC3.2: Given I enter distance `1.2` with unit `km`, Then `distance={value:1.2, unit:'km'}` is stored; value must
  be > 0 and ≤ 1,000; the unit chips default to `settings.units.distance` (`km|mi`; `m` accepted from import only).
- [ ] AC3.3: Given I pick pain during 4 and pain after 6 on `ScalePicker`s (unset by default), Then `painDuring=4` and
  `painAfter=6` are stored; "Clear" returns either to unset (field absent).
- [ ] AC3.4: Given I tap feeling chips "Tired" and "Sore", Then `feltTags=['tired','sore']` is stored (multi-select,
  order = reference order); notes ≤ 2,000 chars are stored in `feltNotes`.
- [ ] AC3.5: Given the "More details" disclosure state, When I reopen the form later, Then it remembers open/closed
  (UX `Disclosure`).

### S4 — As a user who logs late, I want to backdate a session, so that it lands on the right day
- [ ] AC4.1: Given I set "When" to yesterday 7:10 PM start, When I save, Then `startedAt` is that instant and
  `localDate` is yesterday's date in the device zone.
- [ ] AC4.2: Given I pick a start time later than now + 5 min, Then Save shows "Start time can't be in the future".
- [ ] AC4.3: Given a session starting 23:40 lasting 45 min, Then its `localDate` is the start day (ADR-0008) and it
  counts toward that day's active minutes only.
- [ ] AC4.4: Given a session saved during DST fall-back at 01:30 (ambiguous hour), Then `startedAt` is a unique UTC
  instant and `localDate` is correct (tested with a synthetic zone).

### S5 — As a user, I want to view, edit, and delete sessions safely, so that mistakes don't stick
- [ ] AC5.1: Given a session, When I open `/log/exercise/:sessionId`, Then I see activity label, start time (with zone
  hint if `tz` differs from device), duration, intensity word, and any optional fields; an "Edit" action reveals the
  same form prefilled; "Save changes" updates the row (`updatedAt` stamped, `localDate` recomputed if `startedAt`
  changed).
- [ ] AC5.2: Given I delete a session (⋯ → Delete), Then it is soft-deleted (`deletedAt` set), disappears from Today,
  Journal, and metrics, and a snackbar "Exercise deleted. [Undo]" appears; Undo restores it (`deletedAt` removed).
- [ ] AC5.3: Given I cancel a form with content, Then the sheet "Keep this as a draft?" appears; drafts autosave
  (debounced 500 ms, `drafts` key `form:exercise`) and reopening offers "Continue your exercise from <time>?".
- [ ] AC5.4: Given an IndexedDB write fails, Then the form is kept, the draft is kept, and the calm banner "Couldn't
  save just now. Your entry is kept as a draft — try again." is shown.

### S6 — As a user, I want exercise visible in my day views, so that I see it alongside meals and check-ins
- [ ] AC6.1: Given sessions today totalling 35 min, When I view `/today`, Then a third tally tile "Active minutes 35"
  with meta "from 2 sessions" is shown (no target, no bar), and sessions appear in the timeline as
  "🚶 Walk · 20 min · Effort 2" with ⋯ → Edit · Delete.
- [ ] AC6.2: Given the Journal, When I select the "Exercise" filter chip, Then only exercise sessions are listed,
  grouped by `localDate`.
- [ ] AC6.3: Given the day detail `/journal/:date`, Then that day's sessions appear in the timeline in `startedAt`
  order.

### S7 — As a user whose care plan doesn't include exercise, I want to turn the module off, so that the app stays simple
- [ ] AC7.1: Given the module list in Settings (rendered from `registry.all()`, spec 001), When I switch "Exercise"
  off, Then `settings.modules.exercise=false` is saved and the Quick-add tile, Today tile, timeline entries, Journal
  filter, Trends chip (010), and goal-builder exercise metrics (009) are hidden.
- [ ] AC7.2: Given the module is off, Then no `ExerciseSession` row is modified or deleted, and JSON and CSV exports
  still include all sessions.
- [ ] AC7.3: Given goals whose `rule.metricId` belongs to module `exercise`, When the module is off, Then those goals
  are not evaluated and display "Paused · Exercise is turned off" (derived; `Goal.status` unchanged).
- [ ] AC7.4: Given the module is turned back on, Then all prior sessions reappear and affected goals are re-evaluated
  within 1 s.
- [ ] AC7.5: Given the build flag `VITE_FLAG_EXERCISE` is false, Then no exercise route, tile, or metric is reachable
  regardless of settings.

### S8 — As a patient, I want high pain during exercise to get the same calm prompt as other severe pain
(Depends on OQ-1; grill Q1 resolved 2026-10-24 — threshold 8, light notice; owned jointly with spec 005.)
- [ ] AC8.1: Given the red-flag pain threshold `T` from spec 005 (default 8), When I save a session with
  `painDuring ≥ T` or `painAfter ≥ T`, Then after save the light non-modal red-flag notice (spec 005 AC27, UX §6.6) is shown and one
  (Uses spec 005's rule and per-day dedup; aligned 2026-10-24.) `Alert{kind:'red_flag', source:'static', ruleId:'redflag.severe_pain', relatedType:'exercise_session',
  relatedId:<sessionId>, dedupKey:'redflag.severe_pain:<localDate>'}` is stored.
- [ ] AC8.2: Given I edit the session and the pain value stays ≥ T, Then no duplicate alert is created; Given it
  newly crosses T, Then the notice is shown once.

## Data

### Entity: `ExerciseSession` — table `exerciseSessions` (DATA_MODEL §3.10; table already in Dexie v1)
| Field | Type | Req | Validation / notes |
|---|---|---|---|
| common fields | §1.2 | ✔ | `id`, `createdAt`, `updatedAt`, `tz`, `deletedAt?`, `schemaVersion=1` |
| `startedAt` | `Instant` | ✔ | ≤ now + 5 min; indexed |
| `localDate` | `LocalDate` | ✔ | derived from `startedAt` + `tz`; never from form/import; indexed |
| `activity` | `ExercisePreset` | ✔ | `walk, pt, stretching, stairs, breathing, custom` |
| `customActivity` | string 1–60 | iff `custom` | trimmed; forbidden when `activity ≠ custom` (Zod refinement) |
| `durationMinutes` | int 1–600 | ✔ | |
| `intensity` | int 1–5 | ✔ | labels 1 Very easy · 2 Easy · 3 Moderate · 4 Hard · 5 Very hard |
| `steps` | int 0–100,000 | – | |
| `distance` | `{ value: number >0 ≤1000; unit: DistanceUnit }` | – | |
| `painDuring` | `Score10` | – | |
| `painAfter` | `Score10` | – | |
| `feltTags` | `ExerciseFeltTag[]` | – | **DATA_MODEL change required** (see below) |
| `feltNotes` | string ≤ 2,000 | – | |
| `source` | `'manual'` | ✔ | default `manual`; future `import:<provider>` |
| `externalId` | string | – | unused in v2 |

**DATA_MODEL change required**
1. `ExerciseSession.feltTags?: ExerciseFeltTag[]` (≤ 4, unique) where
   `ExerciseFeltTag = 'good' | 'tired' | 'sore' | 'short_of_breath'`, defined in
   `domain/reference/exercise-presets.ts` (codes per ADR-0013; labels "Felt good · Tired · Sore · Short of breath" in
   `features/exercise/strings.ts`). Reason: UX F10/§6.13 captures these as chips; storing them in free text would
   make them unqueryable. Non-indexed → no Dexie version bump. Add to the v1 Zod baseline before v1 ships so
   `exportVersion` stays 1.
2. `Alert.relatedType` adds `'exercise_session'` — only if OQ-1 resolves "yes". Non-indexed enum value; compound
   index `[relatedType+relatedId]` unchanged.
3. ARCHITECTURE §7 `DomainEvent`: add `'exercise.restored'` alongside `exercise.saved | exercise.deleted` (undo
   must re-trigger goal evaluation, same as meals/reactions).

**Reference data:** `ExercisePreset` labels: Walk · PT exercises · Stretching · Stairs · Breathing · Custom.
Duration chips: 5, 10, 15, 20, 30, 45 min + Other.

**Indexes:** existing `startedAt, localDate, updatedAt` suffice (Today/Journal by `localDate`; goals/trends by
`localDate` range). No new index.

**Export / import impact (spec 007):** table already exported (tombstones included). CSV `exercise_sessions.csv`
(deleted rows excluded) columns: `id, local_date, started_at, tz, activity, activity_label, custom_activity,
duration_minutes, intensity, intensity_label, steps, distance_value, distance_unit, pain_during, pain_after,
felt_tags, felt_tags_labels, felt_notes, source`. Import recomputes `localDate`. No `exportVersion` bump if change 1
lands in the v1 baseline; otherwise an additive importer step is not needed (field optional).

**Migration:** none (no index change, field optional).

## Behavior & rules
- **Defaults** (`domain/exercise/defaults.ts`, pure): from the most recent live session by `startedAt`: `activity`,
  `customActivity`, `durationMinutes`, `intensity`. Optional fields are never prefilled. Custom-name chips: up to 3
  distinct `customActivity` values (case-insensitive by normalized key), most recent first.
- **Start time:** "When" shows "Ended now · started HH:MM" by default (`startedAt = clock.now() − duration`). Quick
  chips: "Ended now · 30 min ago · 1 h ago · Earlier…". Earlier opens native date/time picker for the start time.
- **Day attribution:** by `startedAt` local date only (no splitting across midnight).
- **Active minutes (Today tile, derived):** `Σ durationMinutes` of live sessions with `localDate = today`, all
  activities. Hidden when the module is off; shows "0" with meta "none yet" when on and none logged (neutral).
- **Edits:** recompute `localDate`; emit `exercise.saved`. Deletion: soft; emit `exercise.deleted`; undo emits
  `exercise.restored`.
- **Validation messages** are inline, calm, and never block for optional fields left empty.
- **Unit display:** distance in stored unit with conversion for display per `settings.units.distance`
  (`domain/units/convert.ts`). Steps unitless.
- **Offline:** fully functional; no network.
- **Edge cases:** zero sessions → Today tile "0"; sessions on a day with no other entries count as a "logged day"
  for 009 streaks (grill D17); changing `tz` between entries shows "(3:40 PM Chicago time)" hint (UX §7).

## UX notes
Follow UX §6.13 wireframe and F10. Deltas introduced by this spec (UX owner to fold into 000 or `docs/ux/008-…`):
- "Pain after" `ScalePicker` added under "More details" below "Pain during" (D12 requires during/after; UX §6.13 shows
  only "Pain during").
- "How it felt" chips map to `feltTags`; free text to `feltNotes`.
- Module toggle lives in the Settings module list from spec 001 (no new route).
Routes: `/log/exercise/new`, `/log/exercise/:sessionId` (detail + edit in place). `document.title` "HealthTracker —
Log exercise" (never activity names). Targets ≥ 48 px; `IntensityPicker` row of five 64×52 cells with text labels.

## Safety & privacy
- No recommendations ("you should walk more"), no calorie estimates, no intensity advice. Copy follows UX §9.
- Pain prompts only via static `RedFlagRules` (spec 005) — never AI (D10).
- No exercise data in URLs, titles, logs. Sessions are local only; exported only by explicit user action.
- `health-data-privacy.md` applies unchanged.

## Technical Design
**Architecture fit.** Feature slice `features/exercise/` (form, detail, Today tile and timeline row contribution,
Journal filter contribution) registered as `ModuleDefinition` `exercise` in `app/modules.ts` (ARCHITECTURE §5,
ADR-0002):
```ts
// illustrative
const exerciseModule: ModuleDefinition = {
  id: 'exercise', required: false, releaseFlag: 'VITE_FLAG_EXERCISE',
  defaultEnabled: () => true,
  routes: exerciseRoutes, nav: undefined,              // reached via Add sheet + Today/Journal
  metrics: ['exercise.minutes', 'exercise.steps'],    // defined in spec 009 catalog
  eventHandlers: [],                                   // goals module subscribes to exercise.* itself
  exportTables: ['exerciseSessions'],
};
```
Contributions consumed by: Quick-add sheet (tile), Today (tally tile + timeline), Journal (filter), Trends (010),
goal builder (009).

**Domain (pure).** `domain/schemas/exercise-session.ts` (Zod, incl. refinements for `customActivity` and `feltTags`
uniqueness); `domain/reference/exercise-presets.ts` (presets, felt tags, duration chips, intensity labels keys);
`domain/exercise/defaults.ts` (`lastSessionDefaults(sessions)`, `recentCustomNames(sessions, 3)`);
`domain/aggregates/daily-aggregates.ts` gains `exerciseMinutesByActivity`, `exerciseSteps`, `exerciseSessionIds`.

**Repository.** `ExerciseRepository extends Repository<ExerciseSession>` in `repositories/dexie/exercise-repo.ts`:
```ts
interface ExerciseRepository extends Repository<ExerciseSession> {
  listByLocalDate(date: LocalDate): Promise<ExerciseSession[]>;
  listByLocalDateRange(from: LocalDate, to: LocalDate): Promise<ExerciseSession[]>; // goals, trends
  latest(): Promise<ExerciseSession | undefined>;                                   // defaults (startedAt desc)
}
```

**Application.** `application/services/exercise-service.ts`:
```ts
interface ExerciseService {
  log(draft: ExerciseDraft): Promise<{ session: ExerciseSession; redFlags: Alert[] }>;
  update(id: string, draft: ExerciseDraft): Promise<{ session: ExerciseSession; redFlags: Alert[] }>;
  remove(id: string): Promise<void>;   // soft delete
  restore(id: string): Promise<void>;
}
```
Flow: Zod parse → derive `localDate` → (if OQ-1 yes) `RedFlagRules.evaluateExercise(session)` synchronously →
one transaction `[exerciseSessions, alerts, changes]` via base repository → emit `exercise.saved|deleted|restored
{id, localDate}` after commit (ADR-0010). Goal re-evaluation is a goals-module handler (spec 009).

**Performance.** Save < 100 ms; Today query < 50 ms via `localDate` index; 1,500 sessions in reference dataset.

## Test plan
| Test | Level | ACs |
|---|---|---|
| Schema: required fields, ranges (duration 1–600, intensity 1–5, steps, distance, pain), `customActivity` iff custom, `feltTags` enum/unique | unit `exercise-session.test.ts` | 1.4, 1.5, 3.1–3.4 |
| `localDate` derivation incl. 23:40+45 min, DST ambiguous hour, non-device `tz` | unit `local-date.test.ts` | 4.1, 4.3, 4.4 |
| `lastSessionDefaults`, `recentCustomNames` (empty history, deleted sessions ignored, case-insensitive dedupe) | unit | 1.2, 2.1, 2.3 |
| Repo: put stamps metadata + change row; soft delete/restore; `listByLocalDate` excludes deleted; `latest()` | integration (fake-indexeddb) | 1.3, 5.2 |
| Service: `log` stores exact fields, emits `exercise.saved` only after commit; `restore` emits `exercise.restored`; write failure → no event | service test (fixed clock) | 1.3, 5.2, 5.4 |
| Service: red-flag pain ≥ T creates one static alert, dedup on edit, new crossing prompts once | service test | 8.1, 8.2 |
| Form: no preselection on first use + reason; prefill from last; duration change recomputes start unless edited; future start rejected; Other-minutes validation | RTL | 1.2, 1.4, 2.1, 2.4, 4.2 |
| Form: More details fields, Clear on scales, disclosure memory, draft prompt on cancel/reopen, write-failure banner | RTL | 3.1–3.5, 5.3, 5.4 |
| Detail/edit/delete with Undo snackbar | RTL | 5.1, 5.2 |
| Today tile sum + timeline row; Journal filter; day detail ordering | RTL | 6.1–6.3 |
| Registry: module off hides tile/route/metrics; data untouched; export includes sessions; flag false hides all | integration + RTL | 7.1, 7.2, 7.5 |
| Goals paused (derived) when module off; re-evaluated on re-enable | service test (with 009 runner) | 7.3, 7.4 |
| CSV columns for `exercise_sessions.csv` | integration (spec 007 harness) | 7.2 |
| E2E 390×844: Add → Exercise → walk/15/3 → Save; repeat-last in 3 taps; offline run; no network requests | Playwright | 1.1, 1.3, 1.6, 2.2 |
| Perf smoke: save path < 100 ms (×3 CI) on reference dataset | perf | 1.7 |

## Open questions
| # | Question | Owner | Resolution |
|---|---|---|---|
| OQ-1 | Should `painDuring`/`painAfter` ≥ threshold trigger the static care prompt (UX Q-UX-6 proposes yes)? Requires `Alert.relatedType='exercise_session'`. | User + spec 005 | Proposed yes; S8 conditional |
| OQ-2 | UX §6.13 omits "Pain after" though D12 and DATA_MODEL include it — this spec adds it under More details. | UX designer | Proposed: add |
| OQ-3 | Should goals support a specific custom activity (e.g. "Pool walking minutes")? v2 builder offers presets + "any activity" only. | User / spec 009 | Deferred |
| OQ-4 | Should "Active minutes" on Today exclude `breathing` (low exertion)? Currently all activities count. | User | Proposed: count all |
