# Plan — 003 Diet stages
Spec: docs/specs/003-diet-stages.md · Branch: feat/003-diet-stages · Release: v1 · Estimate: 4 sessions · Status: In review
Depends on: plans/001-project-scaffold-plan.md (all phases); consumed by plans/002-patient-profile-plan.md (002-C4 setup step 3) and spec 004 (`stageAt` for stage notes, AC25/AC27), 009 (`dietStage.changed`, AC28), 007 (`import.completed`, AC29)

## Approach
Domain first, because the hard part is the history algebra: verbatim D1 reference content with a snapshot test, the
strict `DietStageEntrySchema`, `deriveDirection`, `startInstantFor` (DST-safe date→instant), `stageAt`/`stageOnDate`,
`checkHistoryInvariants`/`repairHistory`, and pure planners (`planInitial`, `planChange`, `planEdit`, `planDelete`,
`planUndo`) that return the full row-change set and are validated against the invariants — exercised by a seeded
property test. `DietStageEntriesRepository` + `DietStageService` then apply each plan in one transaction and emit
`dietStage.changed` after commit; the `diet` module registers routes, the Progress "Stage" segment, the More row, the
Today badge slot and the post-import repair job. UI follows (guide/About, shared `StagePicker`, badge, Stage screen with
history, change flow with backdating and Undo, entry edit/delete, Journal stage rows), then E2E and docs. No Dexie bump
or new field.

## Progress
| Phase | Tasks | Done |
|---|---|---|
| A — Reference content & domain | 5 | 5 |
| B — Repository, service & module | 3 | 3 |
| C — Hooks & UI | 6 | 6 |
| D — E2E & docs | 2 | 2 |

## Phase A — Reference content & domain
Goal: pure, exhaustively tested stage content and history logic · Exit criteria: `npm test` green for
`src/domain/reference/diet-stages*`, `src/domain/diet/**`, `diet-stage-entry` schema; property test (1,000 seeded runs)
green; AC3, AC10, AC12, AC14, AC23, AC24 verified by unit tests.

- [x] 003-A1 — Diet-stage reference module and D1 strings
  - Files: `src/domain/reference/diet-stages.ts`, `src/features/diet-stages/strings.ts`, `src/domain/reference/diet-stages.content.test.ts`, `src/test/fixtures/reference/d1-diet-stages.json`
  - Do: `STAGE_CODES`, `StageCode`, `DIET_STAGES` (order 1–7, `nameKey`, `shortKey`, `keyFoodsKey`; `descriptionKey`/`purposeKey` only where D1 supplies text — NPO, Low-residue), `stageOrder()`, `POST_SURGICAL_TIP_KEYS`; strings = names, short names, key-food lines and three tips verbatim from spec §Reference content; glyphs ①–⑦.
  - Tests: unit snapshot — every name, key-food line and tip equals the fixture copied from grill D1 character-for-character (documented list-punctuation normalisation only); order and codes stable.
  - Satisfies: AC1 (content), AC3
  - Note: mechanical choices — keys follow the 002 procedures pattern (`stage.<code>.name|short|keyFoods|purpose`, `tip.<name>`), resolved from `dietStageStrings.stage.<field>[code]` / `.tip`; glyphs live in `strings.ts` (`stage.glyph`). D1 supplies purpose text for NPO ("GI rest; IV hydration") and Low-residue ("Common after lower GI/colorectal surgery") only and no separate description text, so `purposeKey` is set for those two stages and `descriptionKey` for none (OQ-003-4); each key-food line is the full D1 text after the name, so the purposes also remain inside it. The 002 placeholder string stays until 003-C2. Also exported: `dietStage(code)`, `StageOrder`, `PostSurgicalTipKey`.
  - Note: the content test lives in `domain/` (plan file list) but must read `features/diet-stages/strings.ts`, which the layer rule forbids; that single test-only import carries an `eslint-disable-next-line import/no-restricted-paths` with the reason. The fixture `d1-diet-stages.json` was extracted programmatically from grill-notes D1 (no retyping).
  - Note: follow-up fix (user decision 2026-10-25, OQ-003-4) — source: docs/discovery/diet-stages-reference.md, 2026-10-25. Every stage now has `descriptionKey`/`purposeKey` (both required in `DietStage`), with strings taken verbatim from that file's "Description:" / "Purpose:" bullets (generated from the file, not retyped); this replaces the earlier D1-excerpt purposes for NPO/Low-residue. Key foods, names and tips are unchanged (D1, AC3). The content test reads the file itself (`?raw` import) and asserts both strings per stage; spec §Reference content and OQ-003-4 updated.
- [x] 003-A2 — Entry schema, direction and date→instant
  - Files: `src/domain/schemas/diet-stage-entry.ts`, `src/domain/schemas/diet-stage-entry.test.ts`, `src/domain/diet/{direction.ts, direction.test.ts, start-instant.ts, start-instant.test.ts}`, `src/test/factories/diet-stage-entry.ts`, `src/test/fixtures/export/v1-stage-history.json`
  - Do: strict schema (`stageCode`, `startedAt`, `endedAt?` with `endedAt > startedAt` refinement, `direction`, `notes?` ≤ 2,000 trimmed); `deriveDirection(prev?, next)`; `startInstantFor(date, now, tz)` (today → now; past → first existing instant of the local day via `@date-fns/tz`; future → invalid) plus edit variant keeping the existing instant when the date is unchanged.
  - Tests: unit — all 7×7 direction pairs + no-prev `start`; `America/Chicago` past date → 00:00 local; DST-gap day (`America/Sao_Paulo` historical rule) → first valid instant; future rejected; fixture (regress, same-stage repeat, tombstone) parses.
  - Satisfies: AC10, AC12, AC14 (rule), AC19 (instant rule)
  - Note: mechanical choices — the schema also exports `StageCodeSchema`, `DietStageDirection`, `DIET_STAGE_ISSUES` (stable code `dietStage.endedAt.notAfterStart`) and the unrefined `DietStageEntryObjectSchema` for form `.pick()` (same pattern as 002's profile schema); notes reuse `NotesText` (trimmed, 1–2,000, so a blank note must be omitted). `startInstantFor` returns `{ok:true, instant}` (ISO UTC string) or `{ok:false, reason:'future'}` and throws `RangeError` on a malformed date; the first instant of a day comes from `new TZDate(y, m-1, d, tz)`, which resolves a skipped 00:00 forward (verified for `America/Sao_Paulo` 2018-11-04 → 03:00Z). The edit variant is `editStartInstantFor(date, currentStartedAt, now, tz)`, comparing the current start date in `tz`. Golden `v1-stage-history.json` is a full v1 envelope (Clear → Full → Soft → Pureed → Soft, plus a soft-deleted Low-residue left by an undone change).
- [x] 003-A3 — `stageAt`, `stageOnDate` and period durations
  - Files: `src/domain/diet/{stage-at.ts, stage-at.test.ts, stage-on-date.test.ts, duration.ts, duration.test.ts}`, `src/domain/dates/day-diff.ts` (create if 002-A3 hasn't)
  - Do: `stageAt(entries, t)` binary search over live entries sorted by `startedAt`, `startedAt ≤ t < (endedAt ?? +∞)`, UTC ms comparison, soft-deleted ignored; `stageOnDate(entries, date, tz, now)` = `stageAt(min(endOfLocalDay, now))`; `periodDays(entry, now, tz)` via `calendarDaysBetween` (0 allowed).
  - Tests: unit — AC24 boundary example (23:59:59.999 vs 00:00:00.000, before first entry → undefined); deleted entries ignored; DST night; `stageOnDate` for today vs past day; durations "6", same-day 0.
  - Satisfies: AC7 (duration), AC15 (durations), AC17 (day stage), AC24, AC25 (lookup), AC27
  - Note: mechanical choices — `stageAt` returns the matching **entry** (spec §Behavior: "returns the entry with `startedAt ≤ t < …`"); AC24's stage is `stageAt(…)?.stageCode`. It is generic over `StagePeriod` (`stageCode`/`startedAt`/`endedAt`/`deletedAt`) so planners can pass draft rows, and accepts a `Date` or an ISO instant. `stageOnDate` lives in `stage-at.ts` (the plan lists no separate source file) together with `endOfLocalDay(date, tz)` (date-fns `endOfDay` on a noon `TZDate`, correct on 23/25-hour days). `domain/dates/day-diff.ts` already existed (002) and is reused.
- [x] 003-A4 — History invariants and post-import repair
  - Files: `src/domain/diet/{history-invariants.ts, history-invariants.test.ts}`
  - Do: `checkHistoryInvariants(liveEntries, now)` → list of violations for (a)–(e) of AC23; `repairHistory(liveEntries)` → planned writes: sort by `startedAt` (tie → newer `updatedAt` last), soft-delete entries sharing `startedAt` with a later-sorted one, chain `endedAt` to next `startedAt`, clear last `endedAt`, recompute directions; never touches `stageCode`/`notes`.
  - Tests: unit — each invariant violation detected; repair of two open entries, duplicate `startedAt`, overlapping ranges yields a valid history and leaves codes/notes untouched.
  - Satisfies: AC23, AC29 (logic)
  - Note: mechanical choices — violations are `{code, entryIds}` with codes `open_count` (a), `not_contiguous` (b), `ended_not_after_start` (c), `duplicate_start` (d), `future_start` (e); instants compared as UTC ms; tombstones in the input are ignored. Planned writes are a shared `HistoryWrite` union (`put` of a `PlannedEntry` = stage fields + `tz`, metadata stamped by the repository; `delete`; `restore`) reused by 003-A5; `repairHistory` returns only the rows that change (deletes first, then puts) and keeps each row's `tz`. `applyHistoryWrites(rows, writes)` (resulting live rows) was added for validating plans against the invariants (used by the tests here and the A5 planners). Prettier was also applied to the A2 test files (formatting only).
- [x] 003-A5 — Pure history planners and property test
  - Files: `src/domain/diet/{history-ops.ts, history-ops.test.ts, history-ops.property.test.ts}`, `src/test/generators/stage-history.ts`
  - Do: `planInitial`, `planChange` (target ≠ open stage; `newStart > open.startedAt`; ≤ now; no history ⇒ initial), `planEdit` (move start, adjust predecessor `endedAt`, bounds error with P stage/date context; recompute E + successor direction), `planDelete` (refuse sole entry; extend predecessor to E.`endedAt` or reopen; first-entry successor → `start`), `planUndo(captured previous versions)`; every plan validated by `checkHistoryInvariants` on the resulting set, returning a typed error instead of writes on violation.
  - Tests: unit — first/middle/open edits and deletes, before-current change error carries open start date, sole-entry delete refused; property — 1,000 seeded random sequences of set/change/edit/delete/undo always satisfy invariants (seeded PRNG, no new dependency).
  - Satisfies: AC4, AC9, AC11, AC13, AC19, AC20, AC21, AC22, AC23
  - Note: mechanical choices — planners take one input object (`rows` incl. tombstones, `now`, `tz`, and `newId` from the ids port for new entries) and return `{ok:true, plan:{writes, captured, open}}` or `{ok:false, error}`. Typed errors: `already_set` (initial with live entries), `future`, `same_stage`, `before_current` {openEntryId, openStartedAt} (AC13 copy + Edit-history link), `not_found`, `out_of_bounds` {predecessor {id, stageCode, startedAt}?, endedAt?, isOpen} (AC20 copy variants), `sole_entry`, `invariant` {violations}. `captured` holds the previous version of every touched row (`undefined` = created) and is the input of `planUndo`, which emits `delete`/`restore`/`put` writes and is refused with `invariant` when later changes make it invalid (stale Undo). Notes are trimmed and a blank note is omitted (`planEdit`: `null`/blank removes, omitted keeps); a moved start stamps the current `tz`. Plans write only rows that actually change. `toPlanned` in `history-invariants.ts` is now exported and accepts any planned row.
  - Note: property test — `src/test/generators/stage-history.ts` reuses the existing mulberry32 `createRng` (two-year-dataset generator) and adds `randomStageOp` + `StageHistorySim` (applies writes like the base repository). Seeds 1–1,000 × 25 ops across Chicago / São Paulo / Berlin / Kolkata; asserts invariants after every op, that refused ops write nothing, and that only a stale Undo can hit the invariant guard. Runs in ~2 s. A mutation check (guard disabled) makes it fail.
  - Note: Phase A exit verified 2026-10-25 — `npx vitest run src/domain/reference/diet-stages src/domain/diet src/domain/schemas/diet-stage-entry` 10 files / 143 tests green, incl. the 1,000-run property test; full `npm test` 97 files / 745 tests; `npm run lint` (incl. boundary tests), `lint:copy`, `typecheck` clean. AC3, AC10, AC12, AC14, AC23, AC24 verified by unit tests at domain level. Spec ACs ticked: AC3 (content snapshot) and AC24 (`stageAt`). AC10/AC12/AC14 also need the UI (003-C4) and AC23 needs the service commit path (003-B2/B3), so they stay open.

## Phase B — Repository, service & module
Goal: every history mutation is one transaction with change rows and a post-commit event; module wired into the registry ·
Exit criteria: `npm test` green for `diet-stage-entries-repository.test.ts`, `diet-stage-service.test.ts`,
`reconcile.diet.test.ts`; AC4, AC8–AC13, AC19–AC23, AC26, AC28, AC29 verified at service level.

- [x] 003-B1 — `DietStageEntriesRepository`
  - Files: `src/repositories/types.ts`, `src/repositories/dexie/{diet-stage-entries-repository.ts, diet-stage-entries-repository.test.ts}`, `src/app/services.ts`
  - Do: extends base `Repository<DietStageEntry>` with `listLive()` (by `startedAt`, live only) and `getOpen()`; wire `repos.dietStages`.
  - Tests: integration — ordering by index, tombstones excluded, `getOpen` undefined with no entries.
  - Satisfies: AC15 (data), AC23 (load path)
  - Note: mechanical choices — the interface `DietStageEntriesRepository` is in `repositories/types.ts` (so `application/` depends on it, not on Dexie); the class is `DexieDietStageEntriesRepository` (`DIET_STAGE_ENTRY_SCHEMA_VERSION = 1`). `listLive()` uses `orderBy('startedAt')` and filters tombstones; `getOpen()` returns the latest live entry without `endedAt`. Wired as `repos.dietStages`; the services wiring test now expects the new key.
- [x] 003-B2 — `DietStageService.setInitialStage` and `changeStage` (+ undo)
  - Files: `src/application/services/{diet-stage-service.ts, diet-stage-service.test.ts}`, `src/app/services.ts`
  - Do: load live entries → planner → `uow.run(['dietStageEntries','changes'])` writing every planned row via the base repository → emit `dietStage.changed {entryId, stageCode}` (open entry) after commit; `changeStage` returns `{entry, undo()}` where undo soft-deletes the new entry and reopens the previous one in one tx and emits again; planner errors surface as typed results (no writes).
  - Tests: service (fake-indexeddb, FixedClock) — initial entry `direction:'start'` without `endedAt`; change = 2 entity rows + 2 change rows in one tx with the same instant; direction per order; before-current date rejected with zero writes; undo restores; event after commit, none on abort; no `alerts` rows written by any mutation; `dietStage.changed` with no handler registered is a no-op (v1).
  - Satisfies: AC4, AC8 (rules), AC9, AC10, AC11, AC12, AC13, AC26, AC28
  - Note: mechanical choices — the spec's signatures return the entry directly, so the plan's "typed results" for planner errors are a typed exception: `DietStageError { error: PlanError }`. It is thrown inside the transaction before any write (codes, ids and instants only, never notes). The history, tombstones included, is read inside the same transaction as the writes (002 review #1 pattern). The new entry's id comes from the `ids` port. `dietStage.changed` is emitted after commit for the open entry; `DomainEvent.stageCode` is now typed `StageCode`, as its comment anticipated. The service is wired as `services.dietStages`, and the wiring test expects the new key.
  - Note: not changed here (outside B2's Do): 002 impact report risk — `/setup/stage` calls `setInitialStage` then `saveSetupStep('stage')` in two transactions, and a retry after the second fails gets `already_set`. Left for 003-C2, which wires the setup step.
- [x] 003-B3 — Edit, delete (+ undo), repair job and `diet` module definition
  - Files: `src/application/services/diet-stage-service.ts`, `src/application/services/diet-stage-service.history.test.ts`, `src/application/reconcile.diet.test.ts`, `src/app/modules.ts`
  - Do: `editEntry(id, {date?, notes?})`, `deleteEntry(id)` → `{undo()}` restoring all touched rows exactly (put/restore change rows), `repairAfterImport()` → rows changed; `diet` `ModuleDefinition` (required) contributes routes `/progress/stage`, `/progress/stage/change`, `/progress/stage/entry/:entryId`, `/more/stages`, Progress segment "Stage" (order 1), More row "Diet stage guide", Today header badge slot, and reconcile job `diet.repairHistory` run on `import.completed` (event handler → `reconcile.run('import.completed')`).
  - Tests: service — edit moves predecessor `endedAt` in the same tx; bounds violations write nothing; delete open/middle/first with undo; sole-entry delete refused; emitting `import.completed` with a corrupted history repairs it and writes change rows; invariants hold after every mutation.
  - Satisfies: AC19, AC20, AC21, AC22, AC23, AC29
  - Note: user decision 2026-10-25 (Q2 a) — this task implements `editEntry`, `deleteEntry` (+ `undo()`), `repairAfterImport()` and the after-import repair job only. The diet module's screen registrations move to the Phase C task that builds each screen: `/more/stages` route + More row "Diet stage guide" → 003-C1; `/progress/stage` route + Today header badge slot → 003-C3; `/progress/stage/change` → 003-C4; `/progress/stage/entry/:entryId` → 003-C5. The Progress segment "Stage" (order 1) was already registered by 001. `src/app/modules.ts` is unchanged here.
  - Note: mechanical choices — the repair job is wired in `app/services.ts` (`ModuleDefinition` has no reconcile-job field, and static definitions can't reach the service): `reconciler.register({id:'diet.repairHistory', moduleId:'diet'})` runs `repairAfterImport()` only for trigger `import.completed` (added to `ReconcileTrigger`), and an `events.on('import.completed')` handler calls `reconciler.run('import.completed')`. `repairAfterImport` reads live rows in the write transaction, writes only changed rows (change row each) and emits `dietStage.changed` when it changed something. `editEntry` patch = `{date?, notes?: string|null}` (`null`/blank removes the note). Refusals throw `DietStageError` (`out_of_bounds`, `sole_entry`, `not_found`) with nothing written. `reconcile.diet.test.ts` mimics spec 007 with `bulkUpsert(preserveTimestamps)` followed by emitting `import.completed`.
  - Note: Phase B exit verified 2026-10-25 — `diet-stage-entries-repository.test.ts`, `diet-stage-service.test.ts`, `diet-stage-service.history.test.ts`, `reconcile.diet.test.ts` green; full `npm test` 101 files / 783 tests; `npm run lint` (incl. boundary tests), `lint:copy`, `typecheck` clean. AC4, AC8–AC13, AC19–AC23, AC26, AC28, AC29 verified at service level. Spec ACs ticked: AC23, AC26, AC28 (no UI part). Still open: AC4, AC8–AC13, AC19–AC22 (UI in Phase C), AC29 (needs spec 007's merge import to emit `import.completed`; verified here by emitting the event).

## Phase C — Hooks & UI
Goal: guide, picker, badge, Stage screen, change flow, entry edit and Journal rows · Exit criteria: RTL suites green
(`StageGuide`, `StagePicker`, `StageBadge`, `StageScreen`, `StageHistory`, `ChangeStageSheet`, `StageEntryEdit`,
`StageJournalRows`); copy lint passes; AC1–AC22 UI parts checked in spec.

- [x] 003-C1 — Hooks, About content and Diet stage guide
  - Files: `src/features/diet-stages/hooks/{useStageHistory.ts, useCurrentStage.ts}`, `src/features/diet-stages/components/{StageAbout.tsx, StageGuide.tsx, StageGuide.test.tsx}`, `src/features/diet-stages/index.ts`
  - Do: `useStageHistory()` = `useLiveQuery(repos.dietStages.listLive)`; `useCurrentStage()`; `StageAbout` renders key foods (+ description/purpose only when present) and the three tips under "General guidance — follow your care team's instructions."; `/more/stages` lists all 7 in order ①–⑦ followed by the tips.
  - Tests: RTL — all 7 stages in order with verbatim text; tips + label present; no unreviewed description rendered.
  - Satisfies: AC1, AC2 (content component)
  - Note: (from 003-B3, user decision 2026-10-25 Q2 a) also register in the `diet` module (`src/app/modules.ts`): route `/more/stages` (StageGuide) and the More row "Diet stage guide".
  - Note: mechanical choices — since OQ-003-4 is resolved, `StageAbout` always renders Description, Key foods and Purpose (as a `dl` with those three labels, the bullet labels used in the reference file), followed by the tips; the guide renders each stage's About without tips (heading = glyph + full D1 name) and then `StageTips` once at the end. `useStageHistory()` returns `undefined` while loading; `useCurrentStage()` returns `undefined` / `null` (none) / the open entry. Registered: route `/more/stages` (`features/diet-stages/routes.tsx`) and More row "Diet stage guide" (order 30, between Care team and Preferences per UX §6.12) as a feature component (`MoreStageGuideRow`), so its label stays in the feature's `strings.ts`. The 001 `MoreScreen.test.tsx` row lists now include it. Styles are in `app/app.css` (`.stage-*`), like the 002 feature styles. The 002 placeholder exports stay until C2.
- [x] 003-C2 — Shared `StagePicker`
  - Files: `src/features/diet-stages/components/{StagePicker.tsx, StagePicker.test.tsx}`, `src/features/diet-stages/index.ts`
  - Do: `radiogroup` of 7 rows (56 px), glyph + name, no preselection, optional `currentCode` marked "current" and not selectable, per-row "About ▾" button (`aria-expanded`) expanding `StageAbout` inline; exported for 002 `/setup/stage` together with a `SetInitialStage` helper calling `DietStageService.setInitialStage`.
  - Tests: RTL — nothing selected initially; current row disabled + labelled; About expands inline without navigation.
  - Satisfies: AC2, AC4 (UI), AC8 (list)
  - Note: (from plan 002, user decision 2026-10-24) `src/features/diet-stages/index.ts` currently exports PLACEHOLDERS for 002 (`components/StagePickerPlaceholder.tsx`: a `StagePicker` that offers no stage, `useSetInitialStage()` returning `undefined`, `useCurrentStageLabel()` returning `undefined`). This task must replace them with the real `StagePicker` and the set-initial-stage helper (keeping the `StagePickerProps`/`SetInitialStage` contract or updating 002's `SetupStage`), delete the placeholder file, and re-enable 002's `/setup/stage` Next and the `/setup/done` "Diet stage" line; then re-check spec 002 AC11 and AC21 (stage part).
  - Note: done — the placeholder file and its string are deleted; `index.ts` exports the real `StagePicker` (same `StagePickerProps` contract: string codes, `currentCode?`), `useSetInitialStage()` (now always defined; validates the code with `StageCodeSchema`, then calls `DietStageService.setInitialStage(code, since)`) and `useCurrentStageLabel()` ("⑤ Soft foods" or `undefined`). `SetupStage`'s Next is enabled once a stage is picked, and `/setup/done` shows "Diet stage: …" with no change to 002 code beyond comments. 002 tests: the placeholder test became a real picker + service flow test, and `SetupDone.test.tsx` gained a stage-line test. Spec 002 AC11 and AC21 re-checked and ticked.
  - Note: mechanical choices — rows show glyph + short name (UX §3.5 short names; the UX picker sketches are close to these). Each row is a native radio inside a `fieldset role="radiogroup"` (56 px rows) plus an "About ▾" text button (`aria-expanded`, accessible name "About <stage>") that expands `StageAbout` inline; every row has About, including the current one. The current row's radio is disabled and its name ends in "current".
  - Note: open question (002 impact report, two-save risk) — not changed: if `saveSetupStep('stage')` fails after `setInitialStage` succeeded, or the user goes Back to step 3 after setting a stage, Next gets `already_set` and shows the save-error banner; Skip still continues. Raised to the coordinator with options.
  - Note: resolved, user decision 2026-10-25 (option a) — when a live stage already exists (a retry after `saveSetupStep('stage')` failed, or Back to step 3), `/setup/stage` shows "Current: ⑤ Soft foods" in place of the picker and Since date, Next is enabled, and Next only records step 3 (no second `setInitialStage`); the stage is changed through Change stage. Fixed in `fix(003-C2)` with a failing `SetupStage.test.tsx` case first.
- [x] 003-C3 — Today badge and Stage screen (current card, empty state, history)
  - Files: `src/features/diet-stages/components/{StageBadgeContainer.tsx, StageBadge.test.tsx, StageScreen.tsx, StageScreen.test.tsx, StageScreen.empty.test.tsx, StageHistory.tsx, StageHistory.test.tsx}`
  - Do: badge `[ ⑤ Soft foods ▸ ]` on `--surface-2` (no per-stage colour) → `/progress/stage`; no stage → "Set diet stage ▸" dashed; Current card "⑤ Soft foods", "Since Oct 18 · 6 days", description if present, "About this stage ▾", full-width **Change stage**, footer copy; empty state "No diet stage set yet." + **Set stage** (opens picker, creates first entry via `setInitialStage`); History newest first: glyph + short name, "Mon D – Mon D" / "– now", "6 d", quoted note, rows → `/progress/stage/entry/:entryId`; same-stage periods not merged.
  - Tests: RTL with FixedClock 2026-10-24 — badge both states; current card copy; empty state creates first entry; history order, durations, Soft → Pureed → Soft = 3 rows.
  - Satisfies: AC5, AC6, AC7, AC15, AC16
  - Note: (from 003-B3, user decision 2026-10-25 Q2 a) also register in the `diet` module: route `/progress/stage` (StageScreen) and the Today header badge (`today-header` slot, `StageBadgeContainer`).
  - Note: registered — route `/progress/stage` (`StageScreen`) and the Today `today-header` contribution `stage-badge` (order 20, after the 002 day counters). The static module route takes precedence over the 001 shell's `/progress/:segment`. So that the screen keeps the Progress heading and segmented control, the shell's frame was extracted as `ProgressFrame` in `app/shell/ProgressScreen.tsx` (additive refactor; the shell uses it too, behaviour unchanged).
  - Note: mechanical choices — Empty-state **Set stage** opens a `SetStageSheet` (shared `StagePicker` + "Since" date, default and max today, Save disabled with "Pick a stage." until a stage is picked) that calls `setInitialStage`. The current card shows the description (OQ-003-4 resolved), and "About this stage ▾" (001 `Disclosure`) shows key foods, purpose and tips (`StageAbout showDescription={false}`, so the description isn't repeated). Durations: "N days" ("1 day"); an open entry started today shows "today" on the card and in History. History ranges are "Mon D – Mon D" (spec wording; UX sketches shorten the end date) in `clock.tz()`. Notes are in straight quotes as in the UX. Each row links to `/progress/stage/entry/:id`, and its accessible name is its visible text. The change and entry routes land in C4/C5, so these tests record the navigation target.
- [x] 003-C4 — Change flow: picker route, confirm sheet, backdating, Undo
  - Files: `src/features/diet-stages/components/{ChangeStageScreen.tsx, ChangeStageSheet.tsx, ChangeStageSheet.test.tsx}`
  - Do: `/progress/stage/change` with "Current: …" and `StagePicker(currentCode)`; selecting opens sheet "Move to ④ Pureed?" with Starting (native date, default today, max today) and optional Note (≤ 2,000); Save → `changeStage`; snackbar "Diet stage set to Pureed from today." / "…from Oct 20." with **Undo** ≥ 10 s; before-current error "That's before your current stage began (Oct 18). Edit history instead?" + **Edit history** link; identical copy for every direction; draft for the note.
  - Tests: RTL — current not selectable; identical copy up/down, no "regress"/"setback"/direction words; backdated snackbar date; error + link target; date input `max` = today; Undo calls returned `undo()`.
  - Satisfies: AC8, AC9, AC10, AC11, AC12, AC13, AC14
  - Note: (from 003-B3, user decision 2026-10-25 Q2 a) also register in the `diet` module: route `/progress/stage/change` (ChangeStageScreen).
  - Note: registered — route `/progress/stage/change` (`ChangeStageScreen`, `fullScreen`, since it has a "✕ Cancel" top bar like the UX sketch).
  - Note: mechanical choices — after Save the app returns to `/progress/stage` (replace) and the Stage screen shows the snackbar (001 `Snackbar`, ≥ 10 s, `role="status"`) with **Undo**, which calls the `undo()` returned by `changeStage`. The undo function and message stay in memory (`stage-undo.ts`); router state carries only an opaque id, so no stage name or note goes into history state. The snackbar uses the short stage name ("Pureed", "Soft foods"). `before_current` is shown inline in the sheet (`role="alert"`) with an **Edit history** link to `/progress/stage/entry/:openEntryId`, and nothing is saved. Changing the date clears the message. Other save failures show the 001 `SaveErrorBanner`. The note is a textarea (`maxLength` 2,000) with draft `stage-change-note`, discarded after a save. With no current stage the screen omits "Current: …" and Save behaves as the initial stage (service rule).
- [x] 003-C5 — Entry edit screen
  - Files: `src/features/diet-stages/components/{StageEntryEdit.tsx, StageEntryEdit.test.tsx}`
  - Do: "Edit stage period" — read-only stage row, Start date, Note, sticky **Save**, **Delete** as `--danger` text button; bounds error copy (incl. "…and not in the future." for the open entry); sole live entry → no Delete + meta "To change your stage, use Change stage."; delete snackbar "Stage entry deleted. [Undo]".
  - Tests: RTL — validation copy variants; Delete hidden for sole entry; delete + Undo restores; save updates neighbour range.
  - Satisfies: AC18, AC19, AC20, AC21, AC22
  - Note: (from 003-B3, user decision 2026-10-25 Q2 a) also register in the `diet` module: route `/progress/stage/entry/:entryId` (StageEntryEdit).
  - Note: registered — route `/progress/stage/entry/:entryId` (`StageEntryEdit`, `fullScreen` for the sticky Save bar, like 002's `/more/profile`).
  - Note: mechanical choices — the spec gives the AC20 copy only for entries with a predecessor, so the first-entry variants drop that clause: "Start date must be before this stage ended (<date>).", and "Start date must not be in the future." for a sole open entry (that one can't normally appear because the picker's `max` is today). Stage names in messages are short names, and dates are "Mon D" in `clock.tz()`. Save returns to `/progress/stage` with no snackbar (none specified). Delete returns there with "Stage entry deleted." + **Undo** through the C4 snackbar host. A blank note is sent as `null` (removed). An unknown or deleted id redirects to `/progress/stage`. No draft for this form (the plan names none; same choice as 002's inline care-team editor). Delete uses the `--danger` colour on a text button (`.stage-danger-button`).
- [x] 003-C6 — Journal stage entries and day-row stage label
  - Files: `src/features/diet-stages/components/{StageJournalRows.tsx, StageJournalRows.test.tsx}`, `src/features/diet-stages/index.ts`
  - Do: export a Journal contribution: for a day containing an entry's `startedAt` local date, row "⑤ Moved to Soft foods" (first entry "⑤ Started Soft foods"); a day-label component showing `stageOnDate` (end of day, or now for today); plugged into the 001 Journal shell slot (see Risks).
  - Tests: RTL — moved/started wording; label for a past day vs today; deleted entries absent.
  - Satisfies: AC17
  - Note: not plugged in — the 001 Journal is an empty shell with no slot, and the master plan's accepted default for the "Journal tab has no owning spec" gap is "plans add minimal row contributions only". So the feature index exports `StageJournalRows({date})` ("⑤ Moved to Soft foods" for each entry whose `startedAt` falls on that local day, "⑤ Started …" for the `start` entry) and `StageDayLabel({date})` (`stageOnDate` at the end of the day, or now for today; nothing before the first entry), both in `clock.tz()`. The spec that builds the Journal list places them; AC17 stays open until then (Risks row).
  - Note: Phase C exit verified 2026-10-25 — RTL suites StageGuide, StagePicker, StageBadge, StageScreen (+ `.empty`), StageHistory, ChangeStageSheet, StageEntryEdit, StageJournalRows green (35 tests), plus the updated 002 `SetupStage`/`SetupDone` and 001 `MoreScreen` tests. Full `npm test` 820 tests; `npm run lint` (incl. boundary tests), `lint:copy`, `typecheck`, `build` clean; existing Chromium E2E (mobile-390, mobile-360) 98 passed, including axe and privacy checks on the real `/progress/stage`. WebKit not run (unavailable, user-approved). Spec ACs ticked: AC1, AC2, AC4–AC8, AC10–AC16, AC18–AC22. Still open: AC9 (the 4-tap count is verified by 003-D1's E2E), AC17 (Journal list not built: components only), AC25/AC27 (spec 004), AC29 (spec 007 import).

## Phase D — E2E & docs
Goal: end-to-end proof of the 4-tap change flow and docs · Exit criteria: `npm run ci` green; AC1–AC29 checked in spec
(AC25/AC27 integration re-checked when 004's `meal-service.stage.test.ts` lands).

- [x] 003-D1 — E2E stage change and route coverage
  - Files: `test/e2e/stage-change.spec.ts`, `test/e2e/privacy-urls.spec.ts`, `test/e2e/a11y.spec.ts`
  - Do: from Today: badge → Change stage → row → Save = 4 taps, snackbar text, Undo reverts badge; backdate to a past date updates history; edit + delete with Undo; stage routes added to URL/title privacy and axe lists.
  - Tests: E2E (mobile-390, mobile-360).
  - Satisfies: AC9, AC11, AC12, AC21
  - Note: `stage-change.spec.ts` (America/Chicago, fixed time 2026-10-24 10:00) sets the first stage through the Stage screen's empty-state sheet (`setFirstStage` helper), then: Today badge → Change stage → ④ Pureed → Save = 4 trusted taps (same capture-phase counter as 002's onboarding spec), snackbar "Diet stage set to Pureed from today.", Undo → badge back to ⑤ Soft foods; backdate to Oct 20 → snackbar "…from Oct 20." and history rows; edit Soft's start to Oct 17, delete the open Pureed entry, Undo restores it. `STAGE_ROUTES` (`/more/stages`, `/progress/stage/change`) joined the privacy and axe route loops (`/progress/stage` was already a shell route). The entry edit route (UUID in the path) and a typed stage note are covered by one extra privacy test and one extra axe test, which also checks the change sheet and an expanded About. The axe test waits for the sheet's open animation to finish (mid-fade colours falsely failed contrast). Chromium only (WebKit unavailable, user-approved): 116 passed. Spec AC9 ticked (4-tap count now verified).
- [x] 003-D2 — Docs and status
  - Files: `docs/USER_GUIDE.md` (stage guide, change/backdate, history edits), `docs/platform/ARCHITECTURE.md` §4 `domain/diet/` file list, `docs/platform/SCHEMA_HISTORY.md` (no bump), `docs/ROADMAP.md`
  - Do: document user-visible behaviour; record `history-ops.ts` planners and repair job.
  - Tests: — (docs)
  - Satisfies: Definition of Done item 5
  - Note: USER_GUIDE gains "Diet stages" (guide, current stage, change in 4 taps with Undo, backdating limits, history, edit/delete) and an updated setup step 3 / done-screen text. ARCHITECTURE §4 `domain/diet/` lists every module incl. the `history-ops.ts` planners and the `diet.repairHistory` job. SCHEMA_HISTORY records spec 003 (no Dexie bump, `exportVersion` 1, the finalised `DietStageEntry`, the new golden fixture). ROADMAP 003 → In review. The UX doc's delta list isn't in this task's file list and was not edited; its build-time deltas are in the Notes above (the full-screen change and edit routes, the empty-state Set stage sheet, the first-entry bounds copy, the setup step 3 "Current: …" state). Phase D exit 2026-10-25: lint (incl. boundary tests), lint:copy, typecheck, `npm test` 112 files / 821 tests, build, Chromium E2E 116 passed. `npm run ci` as one command can't pass here, because its E2E step includes the WebKit projects (unavailable, user-approved).

## AC coverage
| AC | Task(s) |
|---|---|
| AC1 | 003-A1, 003-C1 |
| AC2 | 003-C1, 003-C2 |
| AC3 | 003-A1 |
| AC4 | 003-A5, 003-B2, 003-C2 |
| AC5 | 003-C3 |
| AC6 | 003-C3 |
| AC7 | 003-A3, 003-C3 |
| AC8 | 003-B2, 003-C2, 003-C4 |
| AC9 | 003-A5, 003-B2, 003-C4, 003-D1 |
| AC10 | 003-A2, 003-B2, 003-C4 |
| AC11 | 003-A5, 003-B2, 003-C4, 003-D1 |
| AC12 | 003-A2, 003-B2, 003-C4, 003-D1 |
| AC13 | 003-A5, 003-B2, 003-C4 |
| AC14 | 003-A2, 003-C4 |
| AC15 | 003-A3, 003-B1, 003-C3 |
| AC16 | 003-C3 |
| AC17 | 003-A3, 003-C6 |
| AC18 | 003-C5 |
| AC19 | 003-A2, 003-A5, 003-B3, 003-C5 |
| AC20 | 003-A5, 003-B3, 003-C5 |
| AC21 | 003-A5, 003-B3, 003-C5, 003-D1 |
| AC22 | 003-A5, 003-B3, 003-C5 |
| AC23 | 003-A4, 003-A5, 003-B1, 003-B3 |
| AC24 | 003-A3 |
| AC25 | 003-A3, 003-B2 (integration test owned by spec 004) |
| AC26 | 003-B2 |
| AC27 | 003-A3 (display owned by spec 004) |
| AC28 | 003-B2 |
| AC29 | 003-A4, 003-B3 |

## Risks & mitigations
| Risk | Mitigation |
|---|---|
| **Spec gap — Journal contribution contract (AC17):** 001's Journal is an empty shell and `ModuleDefinition` has no journal contribution type; the Journal day list is built by later specs. | 003-C6 ships the stage row + day-label components and a domain-tested `stageOnDate`; integrate into whichever spec builds the Journal list (likely 004) and re-check AC17 there; ask architect whether to add a `journalContributions` slot rather than inventing one here. |
| **Spec gap — `import.completed` → reconcile wiring (AC29):** 001 AC41 defines reconcile triggers only for startup/day/online; 007 emits `import.completed`. | Register an event handler in the `diet` module that calls `reconcile.run('import.completed')` / `repairAfterImport()`; test by emitting the event; confirm with 007 owner. |
| **Spec gap — stage description on Current card (AC7):** AC7 shows "the stage description" but OQ-003-4 says only NPO/Low-residue have reviewed text. | Render description only when present (no invented text); open question stays with user + care team. |
| AC25/AC27 depend on spec 004 (`MealService`, meal detail). | 003 delivers and unit-tests `stageAt`; the co-owned `meal-service.stage.test.ts` lands with 004 and must be green before AC25/AC27 are ticked. |
| Shared `domain/dates/day-diff.ts` with 002. | Whichever plan lands first creates it; the other reuses. |
| DST/time-zone edge cases in `startInstantFor` and `stageAt`. | Instants compared as UTC ms; DST-gap fixture tests; FixedClock in all service/RTL tests. |
| Property test runtime/flakiness. | Seeded PRNG, fixed seed list in CI, 1,000 runs kept under a few seconds. |
| Open questions OQ-003-2 (edit stage code), -6 (start time), -7 (repair soft-deletes duplicates), -8 (extra prompt for NPO/clear). | Implement spec's v1 positions; all reversible without migration. |
| Copy lint: D1 text must avoid banned words. | Verified in 003-A1; D1 strings contain none today. |

## Rollback / data safety
- No Dexie bump, no new fields, `exportVersion` unchanged; `dietStageEntries` already exist in v1 and export with tombstones.
- Every mutation goes through planners validated by `checkHistoryInvariants` before any write, inside one transaction
  with change rows — an invalid mutation writes nothing.
- Deletes are soft; Undo re-writes captured previous versions (not a hard rollback); `repairHistory` only soft-deletes
  duplicates and adjusts `endedAt`/`direction`, never `stageCode`/`notes`, and runs from reconcile after `import.completed`
  and on `app.started` (user decision 2026-10-25, review 003 SF-1; idempotent, no writes when the history is valid).
- Stage-note Alerts are never modified retroactively (AC26), so a buggy history build cannot corrupt stored notes.
- Rollback of a bad build = redeploy previous static build; entries written remain schema-valid.

## Verification
- `npm run lint && npm run lint:copy && npm run typecheck && npm test && npm run build && npm run test:e2e`.
- Focused: `npx vitest run src/domain/diet src/domain/reference/diet-stages src/application/services/diet-stage-service`.
- Phone checks (installed PWA): read the stage guide; set a stage in setup (or via empty state); change stage from the
  Today badge in 4 taps and Undo; backdate a change and see "from Oct 20"; try a date before the current stage → Edit
  history link; edit a history row's start date and delete a row with Undo; Soft → Pureed → Soft shows three rows; airplane
  mode → all of the above work; no direction words anywhere.

## Done checklist
- [ ] Acceptance criteria AC1–AC29 in docs/specs/003-diet-stages.md are met and checked off.
  - Note: 25 of 29 ticked. Open: AC17 (Journal day list has no owning spec yet; `StageJournalRows`/`StageDayLabel` are
    exported for it), AC25 and AC27 (need spec 004's `MealService` and meal detail; `stageAt` is unit-tested), AC29
    (needs spec 007's merge import to emit `import.completed`; repair verified by emitting the event).
- [ ] Tests per `testing.md` pass; `npm run lint && npm run typecheck && npm test` clean (plus `lint:copy`, E2E).
  - Note: lint, typecheck, `npm test` (821), lint:copy and Chromium E2E (mobile-390, mobile-360: 116) all pass; the
    WebKit projects couldn't run in this environment (user-approved to run on the Mac), so this stays unticked.
- [ ] `code-reviewer` run with no open blocking findings.
  - Note: review stage (003-R), not part of the build.
- [ ] `regression-impact-analyzer` run (touches `domain/`, `app/modules.ts`, shared Journal/Today slots).
  - Note: review stage (003-R). Shared areas touched: `app/shell/ProgressScreen.tsx` (`ProgressFrame` extracted),
    `application/reconcile.ts` (`import.completed` trigger), `DomainEvent.stageCode` typed, `app/services.ts` wiring,
    002's `SetupStage`.
- [x] Docs updated (`docs/USER_GUIDE.md` diet stages; `docs/platform/ARCHITECTURE.md` `domain/diet/`).
- [x] Roadmap status updated in `docs/ROADMAP.md`.
