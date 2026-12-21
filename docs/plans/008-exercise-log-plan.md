# Plan — 008 Exercise log with presets
Spec: docs/specs/008-exercise-log.md · Branch: feat/008-exercise-log · Release: v2 · Estimate: 5 sessions · Status: Not started
Depends on: plans 001 (registry, flags, drafts, Quick-add sheet, Settings module list), 005 (`RedFlagRules`, red-flag notice), 006 (Today check-in card layout), 007 (export/CSV harness, `exercise_sessions.csv` header) — all v1 complete. AC7.3/AC7.4 finish with plan 009 Phase C (goal runner).

## Approach
Build the `exercise` module as a vertical slice on the existing v1 `exerciseSessions` table (no Dexie bump, no new index, no migration). Domain first: finalize the `ExerciseSession` Zod schema, reference presets and pure defaults/aggregate helpers. Then `ExerciseRepository` and `ExerciseService` (one transaction with `alerts` and `changes`, events after commit) plus the exercise pain red-flag rule. Then the form (prefill, start-time logic, details, drafts), detail/edit/delete, and the Today/Journal contributions, all reached through the module registry so the module can be switched off. Finish with registry-off behavior, export columns, E2E (3-tap repeat, offline), the save-path perf smoke and docs.

## Progress
| Phase | Tasks | Done |
|---|---|---|
| A — Domain: schema, presets, defaults, aggregates | 4 | 0 |
| B — Repository, service, red flag, module wiring | 4 | 0 |
| C — Log form, drafts, detail/edit/delete | 5 | 0 |
| D — Day views, module toggle, export | 4 | 0 |
| E — E2E, performance, docs | 3 | 0 |

## Phase A — Domain: schema, presets, defaults, aggregates
Goal: every pure rule of the spec exists and is unit-tested in `src/domain/` · Exit criteria: `npm test -- src/domain` green with the new tests; `npm run lint` (layer rules) clean; no Dexie version change.
- [ ] 008-A1 — Finalize `ExerciseSession` schema and exercise reference content
  - Files: `src/domain/schemas/exercise-session.ts`, `src/domain/reference/exercise-presets.ts`, `src/features/exercise/strings.ts`, `src/test/factories/exercise.ts`
  - Do: Verify/complete the v1 baseline schema: `activity` enum `walk|pt|stretching|stairs|breathing|custom`; `customActivity` trimmed 1–60, required iff `custom`, forbidden otherwise (refinement); `durationMinutes` int 1–600; `intensity` int 1–5; `steps` int 0–100,000; `distance {value >0 ≤1000, unit km|mi|m}`; `painDuring/painAfter` Score10; `feltTags` enum `good|tired|sore|short_of_breath`, ≤ 4, unique, reference order; `feltNotes` ≤ 2,000; `source:'manual'`; `externalId?`; `schemaVersion=1`. Reference module: presets + label keys, felt tags, duration chips `5,10,15,20,30,45`, intensity label keys (Very easy…Very hard). Strings for labels and every inline reason in the spec. Factory parses through the schema.
  - Tests: unit `exercise-session.test.ts` — required fields, every bound (0/1/600/601, non-integer), custom iff rule, feltTags enum/unique/order, notes length.
  - Satisfies: AC1.4, AC1.5, AC3.1, AC3.2, AC3.3, AC3.4
- [ ] 008-A2 — Start-time and `localDate` derivation for sessions
  - Files: `src/domain/exercise/start-time.ts`, `src/domain/exercise/start-time.test.ts`, (reuse) `src/domain/dates/local-date.ts`
  - Do: `defaultStartedAt(now, durationMinutes)` = now − duration (ms, UTC); `isFutureStart(startedAt, now)` (> now + 5 min); `sessionLocalDate(startedAt, tz)` via existing `local-date.ts` (start day only, no midnight split).
  - Tests: unit — 23:40 + 45 min stays on start day; DST fall-back 01:30 ambiguous hour yields a unique instant and correct `localDate` (synthetic zone); non-device `tz`; future-start boundary (now+5 min ok, +5 min 1 ms rejected).
  - Satisfies: AC1.3, AC4.1, AC4.2, AC4.3, AC4.4
- [ ] 008-A3 — Prefill defaults from history
  - Files: `src/domain/exercise/defaults.ts`, `src/domain/exercise/defaults.test.ts`
  - Do: `lastSessionDefaults(sessions)` → `{activity, customActivity?, durationMinutes, intensity}` from the most recent live session by `startedAt`, else `undefined` (optional fields never prefilled); `recentCustomNames(sessions, 3)` distinct by normalized key, most recent first.
  - Tests: unit — empty history; deleted sessions ignored; custom last session; case-insensitive dedupe; ordering.
  - Satisfies: AC1.2, AC2.1, AC2.3
- [ ] 008-A4 — Exercise fields in daily aggregates
  - Files: `src/domain/aggregates/daily-aggregates.ts`, `src/domain/aggregates/daily-aggregates.test.ts`
  - Do: add `exerciseMinutesByActivity`, `exerciseMinutesTotal`, `exerciseSteps` (null when none recorded), `exerciseSessionIds`, `exerciseSessionCount` per `localDate`, live rows only; exercise sessions mark the day as logged (D17/D18).
  - Tests: unit — totals by activity, deleted excluded, steps null vs 0, 23:40 session counted on start day only, exercise-only day is logged.
  - Satisfies: AC4.3, AC6.1

## Phase B — Repository, service, red flag, module wiring
Goal: sessions can be stored, edited, soft-deleted and restored through the service with change log, events and red-flag alerts · Exit criteria: repository + service tests green on fake-indexeddb with fixed `Clock`; module registered behind `VITE_FLAG_EXERCISE`.
- [ ] 008-B1 — `ExerciseRepository` (Dexie)
  - Files: `src/repositories/types.ts`, `src/repositories/dexie/exercise-repo.ts`, `src/repositories/dexie/exercise-repo.test.ts`
  - Do: `ExerciseRepository extends Repository<ExerciseSession>` with `listByLocalDate`, `listByLocalDateRange` (for 009/010), `latest()` (`startedAt` desc, live only); built on the base repository (stamps metadata, writes `changes`).
  - Tests: integration (fake-indexeddb) — put stamps `createdAt/updatedAt` + change row in same tx; soft delete/restore; list queries exclude deleted and sort by `startedAt`; `latest()` skips deleted.
  - Satisfies: AC1.3, AC5.2, AC6.2, AC6.3
- [ ] 008-B2 — `ExerciseService` log / update / remove / restore
  - Files: `src/application/services/exercise-service.ts`, `src/application/services/exercise-service.test.ts`, `src/app/services.ts`
  - Do: Zod parse draft → derive `startedAt` default/`localDate` (A2) → one tx `[exerciseSessions, alerts, changes]` → emit `exercise.saved|deleted|restored {id, localDate}` after commit; `update` recomputes `localDate` when `startedAt` changes; write failure rejects with a typed error and emits nothing. Confirm `exercise.restored` is in `DomainEvent` (ARCH §7).
  - Tests: service (fixed clock, stub bus) — exact stored fields for walk/15/3 (`startedAt = now − 15 min`, `tz`, `localDate`, `source='manual'`); events only after commit; restore emits `exercise.restored`; injected tx failure → no event, no row.
  - Satisfies: AC1.3, AC5.1, AC5.2, AC5.4
- [ ] 008-B3 — Exercise pain red flag (static)
  - Files: `src/domain/alerts/red-flag-rules.ts`, `src/domain/schemas/alert.ts`, `src/domain/alerts/red-flag-rules.test.ts`, `src/application/services/exercise-service.ts`
  - Do: `evaluateExercise(session, prev?)` using the spec 005 threshold constant `T` (8): fires when `painDuring ≥ T` or `painAfter ≥ T`; Alert `{kind:'red_flag', source:'static', ruleId, relatedType:'exercise_session', relatedId, dedupKey}` exactly as AC8.1 (see Risks on ruleId); add `'exercise_session'` to `Alert.relatedType`; on update, no duplicate when still ≥ T, new alert/notice only on a new crossing; alerts cascade with the session's soft delete/restore (ADR-0003).
  - Tests: unit rule (7 no, 8 yes, during vs after); service — one alert stored in the save tx, edit stays ≥ T → no duplicate, new crossing → one, delete/restore cascades alert.
  - Satisfies: AC8.1, AC8.2
- [ ] 008-B4 — Register the `exercise` module
  - Files: `src/app/modules.ts`, `src/features/exercise/index.ts`, `src/application/modules/feature-flags.ts`
  - Do: `ModuleDefinition` `exercise` (`required:false`, `releaseFlag:'VITE_FLAG_EXERCISE'`, `defaultEnabled:()=>true`, routes, `addSheetTiles` 5th slot, `todayContributions`, `metrics:['exercise.minutes','exercise.steps']`, `exportTables:['exerciseSessions']`); journal contribution (see Risks — add the contribution type if absent).
  - Tests: integration — flag false → `isEnabled('exercise')` false and no routes/tiles/metrics regardless of settings; flag true + `settings.modules.exercise=false` → disabled.
  - Satisfies: AC7.5, AC7.1

## Phase C — Log form, drafts, detail/edit/delete
Goal: the full log/edit/delete UX of UX §6.13 and F10 works · Exit criteria: RTL tests green; form queried by role/label; Save disabled with visible reason for every invalid state.
- [ ] 008-C1 — `useExerciseForm` hook (prefill, start-time, validation)
  - Files: `src/features/exercise/hooks/useExerciseForm.ts`, `src/features/exercise/hooks/useExerciseForm.test.ts`
  - Do: load `latest()` and recent sessions in `useLiveQuery`; apply A3 defaults; "When" state with `whenEdited` flag — duration change recomputes `startedAt` only while not edited; validation reasons in priority order ("Choose an activity", "Name this activity", "Enter minutes between 1 and 600", "Start time can't be in the future", optional-field reasons).
  - Tests: hook/RTL — no preselection on first use + reason; prefill walk/20/2 with "Ended now · started <now−20>"; duration change recompute vs edited "When"; future start reason.
  - Satisfies: AC1.2, AC2.1, AC2.4, AC4.2
- [ ] 008-C2 — Exercise form: activity, duration, intensity, When
  - Files: `src/features/exercise/components/ExerciseForm.tsx`, `ActivityChips.tsx`, `DurationChips.tsx`, `WhenPicker.tsx`, `ExerciseForm.test.tsx`
  - Do: preset chips + `+ Custom` with name input and up-to-3 recent custom-name chips; duration chips + "Other" numeric input; `IntensityPicker` (five 64×52 cells with text labels); When quick chips "Ended now · 30 min ago · 1 h ago · Earlier…" (native date/time picker for start); sticky "Save exercise" bar showing the reason.
  - Tests: RTL — custom empty → disabled "Name this activity", trimmed name stored; Other 0/601/1.5 → reason, nothing stored; custom last session preselects with "Pool walking"; backdate to yesterday 7:10 PM gives yesterday's `localDate`.
  - Satisfies: AC1.2, AC1.4, AC1.5, AC2.3, AC4.1, AC4.2
- [ ] 008-C3 — "More details" section
  - Files: `src/features/exercise/components/ExerciseDetailsFields.tsx`, `ExerciseDetailsFields.test.tsx`
  - Do: `Disclosure` (remembers open/closed per UX component); steps (int 0–100,000); distance value + unit chips defaulting to `settings.units.distance` (`km|mi`); Pain during and Pain after `ScalePicker`s unset by default with "Clear"; "How it felt" multi-select chips → `feltTags` in reference order; notes ≤ 2,000.
  - Tests: RTL — steps 2500 stored / 100001 reason; distance 1.2 km stored, 0 and 1001 rejected, unit default from settings; Clear removes the field; Tired+Sore → `['tired','sore']`; disclosure state remembered on reopen.
  - Satisfies: AC3.1, AC3.2, AC3.3, AC3.4, AC3.5
- [ ] 008-C4 — Save flow, Quick-add tile, drafts, failure banner, red-flag notice
  - Files: `src/features/exercise/components/LogExerciseScreen.tsx`, `src/features/exercise/routes.tsx`, `src/features/exercise/components/LogExerciseScreen.test.tsx`
  - Do: route `/log/exercise/new` (`document.title` "HealthTracker — Log exercise"); Quick-add "Exercise" tile (5th slot) via `addSheetTiles`; on save return to origin, snackbar "Exercise saved." ≥ 10 s + polite live region; show the spec 005 light red-flag notice when the service returns red flags; drafts autosave (500 ms debounce, key `form:exercise`), cancel-with-content sheet "Keep this as a draft?", reopen prompt "Continue your exercise from <time>?"; IndexedDB failure keeps form + draft and shows the calm banner.
  - Tests: RTL — tile opens route when module on; save returns + snackbar + announcement; pain 8 shows notice; cancel → draft sheet; reopen → continue prompt; simulated write failure → banner, draft kept.
  - Satisfies: AC1.1, AC1.6, AC2.2, AC5.3, AC5.4, AC8.1
- [ ] 008-C5 — Session detail, edit in place, delete with Undo
  - Files: `src/features/exercise/components/ExerciseDetailScreen.tsx`, `ExerciseDetailScreen.test.tsx`
  - Do: `/log/exercise/:sessionId` shows activity label, start time (zone hint when `tz` ≠ device), duration, intensity word, optional fields; "Edit" reveals prefilled form, "Save changes" → `service.update` (draft key `form:exercise-edit:<id>`); ⋯ → Delete → soft delete + snackbar "Exercise deleted. [Undo]" → `restore`; red-flag notice on new crossing.
  - Tests: RTL — fields rendered incl. zone hint; edit changes `startedAt` → `localDate` recomputed and `updatedAt` stamped; delete + Undo restores; edit keeping pain ≥ 8 shows no second notice.
  - Satisfies: AC5.1, AC5.2, AC8.2

## Phase D — Day views, module toggle, export
Goal: sessions appear wherever the day is shown and disappear cleanly when the module is off · Exit criteria: RTL/integration tests green; export golden tests still pass.
- [ ] 008-D1 — Today: Active minutes tile and timeline rows
  - Files: `src/features/exercise/components/ActiveMinutesTile.tsx`, `ExerciseTimelineRow.tsx`, `src/features/exercise/hooks/useTodayExercise.ts`, tests beside
  - Do: third tally tile "Active minutes <Σ>" with meta "from <n> sessions" (no target/bar; "0 · none yet" when none); timeline row "🚶 Walk · 20 min · Effort 2" with ⋯ → Edit · Delete; contributed via `todayContributions`.
  - Tests: RTL — 20 + 15 min → "35" and "from 2 sessions"; zero state; row actions route/delete.
  - Satisfies: AC6.1
- [ ] 008-D2 — Journal filter and day detail
  - Files: `src/features/exercise/components/ExerciseJournalRow.tsx`, journal contribution in `src/features/exercise/index.ts`, journal rendering hook (registry-driven) tests
  - Do: "Exercise" filter chip lists only sessions grouped by `localDate`; `/journal/:date` timeline includes sessions in `startedAt` order.
  - Tests: RTL — filter shows only sessions grouped by day; day detail ordering mixed with meals.
  - Satisfies: AC6.2, AC6.3
- [ ] 008-D3 — Module off/on behavior and CSV export
  - Files: `src/app/modules.ts` (verify), `src/application/transfer/csv/exercise-sessions.ts`, `src/application/transfer/csv/exercise-sessions.test.ts`, registry RTL test
  - Do: Settings module list toggle (spec 001) writes `settings.modules.exercise`; verify every contribution (tile, Today tile, timeline, Journal filter; Trends chip and goal-builder metrics via `metrics`) is hidden when off and returns when on; no session row changed; fill `exercise_sessions.csv` columns exactly as the spec (deleted excluded, labels).
  - Tests: integration + RTL — toggle off hides surfaces, rows unchanged (deep-equal), JSON export includes sessions incl. tombstones, CSV header/rows exact; toggle on → sessions reappear.
  - Satisfies: AC7.1, AC7.2, AC7.4
- [ ] 008-D4 — Goals paused when exercise is off (cross-spec with 009)
  - Files: `src/application/goals/goal-runner.test.ts` (exercise case), `src/features/goals/...` derived status label test
  - Do: Blocked until plan 009-C4/C5 land; add the exercise-specific cases: goals with `exercise.*` metrics are skipped and show "Paused · Exercise is turned off" (stored status unchanged); re-enabling re-evaluates within 1 s.
  - Tests: service test with 009 runner + RTL label.
  - Satisfies: AC7.3, AC7.4

## Phase E — E2E, performance, docs
Goal: flows proven on a phone viewport and docs current · Exit criteria: `npm run test:e2e` green incl. offline run; perf smoke within ×3 budget; docs updated.
- [ ] 008-E1 — Playwright exercise flows
  - Files: `e2e/exercise.spec.ts`
  - Do: 390×844: Add → Exercise → walk/15/3 → Save (snackbar, Today tile, timeline); repeat-last Add → Exercise → Save = 3 taps; module off hides tile; run with `context.setOffline(true)`; route guard fails on any non-app request.
  - Tests: E2E.
  - Satisfies: AC1.1, AC1.3, AC1.6, AC1.7, AC2.2, AC7.1
- [ ] 008-E2 — Performance smoke for save path and Today query
  - Files: `src/test/perf/exercise.perf.test.ts`, `src/test/generators/two-year-dataset.ts` (1,500 sessions present)
  - Do: on the reference dataset measure `ExerciseService.log` (save → result) < 100 ms and `listByLocalDate` < 50 ms (×3 in CI); assert zero network calls (fetch spy).
  - Tests: perf.
  - Satisfies: AC1.7
- [ ] 008-E3 — Documentation
  - Files: `docs/platform/DATA_MODEL.md`, `docs/platform/ARCHITECTURE.md`, `docs/platform/EXPORT_FORMAT.md`, `docs/USER_GUIDE.md`, `docs/ux/000-app-ui.md` (delta note), `docs/ROADMAP.md`
  - Do: confirm `feltTags`, `Alert.relatedType='exercise_session'`; record journal contribution type and final red-flag ruleId; CSV columns; user guide "Logging exercise" (no advice wording); UX delta "Pain after"; roadmap status.
  - Tests: n/a (doc review).
  - Satisfies: — (Definition of Done)

## AC coverage
| AC | Task(s) |
|---|---|
| AC1.1 | 008-B4, 008-C4, 008-E1 |
| AC1.2 | 008-A3, 008-C1, 008-C2 |
| AC1.3 | 008-A2, 008-B1, 008-B2, 008-E1 |
| AC1.4 | 008-A1, 008-C2 |
| AC1.5 | 008-A1, 008-C2 |
| AC1.6 | 008-C4, 008-E1 |
| AC1.7 | 008-E2, 008-E1 |
| AC2.1 | 008-A3, 008-C1 |
| AC2.2 | 008-C4, 008-E1 |
| AC2.3 | 008-A3, 008-C2 |
| AC2.4 | 008-C1 |
| AC3.1 | 008-A1, 008-C3 |
| AC3.2 | 008-A1, 008-C3 |
| AC3.3 | 008-A1, 008-C3 |
| AC3.4 | 008-A1, 008-C3 |
| AC3.5 | 008-C3 |
| AC4.1 | 008-A2, 008-C2 |
| AC4.2 | 008-A2, 008-C1, 008-C2 |
| AC4.3 | 008-A2, 008-A4 |
| AC4.4 | 008-A2 |
| AC5.1 | 008-B2, 008-C5 |
| AC5.2 | 008-B1, 008-B2, 008-C5 |
| AC5.3 | 008-C4 |
| AC5.4 | 008-B2, 008-C4 |
| AC6.1 | 008-A4, 008-D1 |
| AC6.2 | 008-B1, 008-D2 |
| AC6.3 | 008-B1, 008-D2 |
| AC7.1 | 008-B4, 008-D3, 008-E1 |
| AC7.2 | 008-D3 |
| AC7.3 | 008-D4 (with 009-C4) |
| AC7.4 | 008-D3, 008-D4 (with 009-C5) |
| AC7.5 | 008-B4 |
| AC8.1 | 008-B3, 008-C4 |
| AC8.2 | 008-B3, 008-C5 |

## Risks & mitigations
- **Resolved 2026-10-24 — red-flag rule id:** spec 008 AC8.1 now uses spec 005's `redflag.severe_pain` with per-`localDate` dedup, so exercise pain ≥ 8 shares the existing rule (one notice per day).
- **Spec gap — OQ-1 status:** S8 header says grill Q1 resolved, but OQ-1 still reads "Proposed yes; S8 conditional". Plan assumes yes; if no, drop 008-B3 and the notice in 008-C4/C5.
- **Spec gap — Journal contribution:** ARCHITECTURE §5 `ModuleDefinition` has no Journal filter/row contribution; AC6.2 and AC7.1 need one. Add a minimal `journalContributions` field in 008-B4 and record it in ARCHITECTURE (008-E3); no new behavior.
- **Spec gap — "Pain after"** is not in UX §6.13 (OQ-2 proposed add); implement per spec and note the UX delta.
- **Cross-spec ACs:** AC7.1 (Trends chip, goal builder) and AC7.3/7.4 depend on 009/010 surfaces. Registry `metrics` is wired here; final verification sits in 008-D4 (after 009 Phase C) and 010-C3/D5.
- **Schema baseline:** if `feltTags` did not land in the v1 Zod baseline, adding it is still additive (optional) — confirm golden export `v1.json` imports unchanged (008-A1).
- **DST/backdating bugs:** covered by synthetic-zone unit tests (008-A2).
- **`settings.units.distance`** assumed present from spec 001/006 settings; if missing, add it as an optional settings field (non-indexed) and note in DATA_MODEL.

## Rollback / data safety
- No Dexie version bump, no index change, no row transform; `exportVersion` stays 1. Reverting the branch or setting `VITE_FLAG_EXERCISE=false` hides the feature without touching stored sessions.
- Turning the module off never modifies or deletes rows; export always includes sessions with tombstones.
- Deletes are soft with Undo; red-flag alerts follow the session's soft delete/restore only.
- Touches `src/domain/aggregates` and `red-flag-rules.ts` (shared): run `regression-impact-analyzer`; v1 Today tiles and reaction/check-in red flags must keep their tests green.

## Verification
- `npm run lint && npm run typecheck && npm test`
- `npm run test:e2e` (includes offline run and network route guard)
- `npm run build && npm run preview`; on a phone (installed PWA): log a walk via Add → Exercise → Save; repeat-last in 3 taps; backdate to yesterday; pain 8 shows the calm notice; turn the module off/on in Settings and confirm Today/Journal; airplane mode — everything still works; export JSON/CSV contains sessions.

## Done checklist
- [ ] All spec 008 acceptance criteria met and checked off in the spec
- [ ] Tests per `testing.md` pass (domain unit, repository integration, service, RTL, E2E incl. offline, perf smoke); `npm run lint` and `npm run typecheck` clean
- [ ] `code-reviewer` run with no open blocking findings
- [ ] `regression-impact-analyzer` run (touches `domain/` aggregates and red-flag rules)
- [ ] Docs updated (USER_GUIDE exercise section; DATA_MODEL, ARCHITECTURE, EXPORT_FORMAT)
- [ ] Roadmap status updated
