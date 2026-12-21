# Code review — 003 Diet stages

Date: 2026-10-25 · Reviewer: `code-reviewer` skill · Scope: `git diff main...HEAD` on `feat/003-diet-stages`
(87 files, +5,079 / −146; 26 commits, phases 0 and A–D) · Intent: `docs/specs/003-diet-stages.md`,
`docs/plans/003-diet-stages-plan.md` · Criteria: `.claude/rules/*.md`

Each finding below was checked against the code, and SF-1 was also reproduced with a throwaway Vitest case (deleted,
not committed).

User decisions respected (not findings):
- Stage descriptions and purposes come verbatim from `docs/discovery/diet-stages-reference.md`. The content test reads
  that file `?raw`.
- Screen registrations moved into Phase C.
- Setup step 3 shows "Current: …" when a stage exists, and Next then only records the step.

Intentionally open: AC17 (no Journal day list yet; the row components are exported), AC25 and AC27 (spec 004), and
AC29 (end-to-end needs spec 007).

## Verdict: Approve with nits

There are no blocking findings. The history design holds up:
- Pure planners return the full set of row changes, and each plan is validated against the AC23 invariants before
  anything is written.
- The service loads the history *inside* the same transaction as its writes, which avoids the 002 SF-1 read-then-write
  pattern.
- Every row is written through the base repository, so each gets a change row.
- `dietStage.changed` is emitted only after commit, carries only an id and a code, and no Alert is written.
- Undo is a new write built from captured rows, and it is re-validated.
- `stageAt` is pure and compares UTC milliseconds. The DST, before-first-entry and deleted-entry cases are tested.
- A property test runs random mutation sequences (AC23).

The 002 risk where setup step 3 could get stuck on retry is fixed (`bc4a52f`). Two should-fix items concern the
post-import repair path and the event contract for later consumers.

### Check results
| Check | Result |
|---|---|
| `npm ci` | OK |
| `npm run lint` (ESLint + boundary fixtures) | Pass — 0 warnings; 20/20 |
| `npm run lint:copy` | Pass — 18 `strings.ts` files scanned, including diet-stages (no "regress" or "setback" in copy) |
| `npm run typecheck` | Pass |
| `npm test` | Pass — 112 files, 821 tests (the stack traces in the output come from deliberate error-boundary tests) |
| `npm run build` | Pass — `check-dist` OK, 28 hashed assets (stage screens are lazy chunks) |
| `npx playwright test --project=mobile-390 --project=mobile-360` (Chromium) | Pass — 116/116 (including `stage-change.spec`, stage routes in privacy and axe, and the expected-fail network-guard self-test) |

### Blocking
None.

### Should fix
1. **[src/app/services.ts:89-100, src/application/services/diet-stage-service.ts:68-72] The repair runs only once,
   in memory, and an unrepaired history blocks every stage change.** The `diet.repairHistory` job runs only on the
   `import.completed` trigger, which is debounced 500 ms and exists only in memory. Meanwhile every planner calls
   `finalize()`, which re-checks the invariants on the *whole* resulting history.
   **Failure (reproduced):** a history with two open entries, which is what a merge import can leave. Then
   `changeStage('regular', today)` is refused with `invariant`. The user sees only the generic "Couldn't save" banner,
   and set, change, edit and delete all fail. The broken state persists in any of these cases:
   - the app is closed within 500 ms of the import;
   - the job throws (failures are only logged);
   - the violation arrives some other way (an older device clock, or a future import path).

   Nothing re-runs the repair.
   **Fix:** also run `repairAfterImport()` on `app.started`. It is cheap, because the history is under 100 rows and
   the job writes nothing when the history is valid. Alternatively, repair inside `execute()` when the loaded history
   already violates the invariants. Add a service test that starts from a violating history.
   [before 007]
2. **[src/application/services/diet-stage-service.ts:77-79] An Undo or repair that leaves the history empty emits no
   event.** `execute()` emits `dietStage.changed` only when `plan.open` is defined.
   **Failure:** with no stage set, open `/progress/stage/change` directly. This is reachable, because
   `ChangeStageScreen` renders the picker when `current === null`. Save a stage there (`changeStage` falls back to
   `planInitial`), then tap **Undo**. The entry is soft-deleted and the history is empty again, but no event fires.
   AC11 requires `dietStage.changed` on Undo. In 009, a milestone goal evaluated against that stage would not be
   re-evaluated until some other trigger.
   **Fix:** emit an event for "history became empty", either a separate `dietStage.cleared` or an optional
   `entryId`/`stageCode`. Or hide the change route when no stage exists and send the user to Set stage (no Undo
   offered there).

### Nits
- [src/domain/diet/history-invariants.ts:65, :112-144] Invariant (e) `future_start` uses the device's `now`. An entry
  whose `startedAt` is in the future blocks every mutation (same symptom as SF-1), and `repairHistory` doesn't address
  (e). This can happen if an entry was saved while the device clock was ahead and the clock was then corrected, or if
  one is imported. Consider clamping to `now` in the repair, or relaxing (e) to entries the plan touches.
- [src/features/diet-stages/components/ChangeStageSheet.tsx:93, SetStageSheet.tsx:258] Save is not disabled while a
  save is in flight. A double tap sends a second call. The transactions run one after the other, so no duplicate is
  written: the second call is refused (`same_stage` / `already_set`). But that refusal can flash the "Couldn't save"
  banner after a successful save.
- [src/features/diet-stages/components/StageBadgeContainer.tsx:195-197] The badge link's accessible name is
  "⑤ Soft foods": screen readers read the glyph ("circled digit five") and get no "Diet stage" context. Consider
  `aria-label={s.badge.label(name)}`, or a visually hidden prefix.
- [src/features/diet-stages/components/format.ts:88-91] A closed period shows its end as the *successor's start date*
  (for example "Oct 14 – Oct 18" for a period that ended at 00:00 on Oct 18). This matches the spec, but people may
  read Oct 18 as a day on the old stage. Worth a UX confirmation.
- [src/domain/diet/stage-at.ts:21-26] `stageAt` filters and sorts the entries on *every* call, so the binary search
  saves nothing. That is fine for one call, but 004 evidence and 010 exposures call it once per meal. A
  `createStageIndex(entries)` built once would avoid repeated sorting (see the impact report).
- [src/features/diet-stages/components/stage-undo.ts:117-118] The Undo hand-off is held in a module variable. It is
  intentionally lost on reload, but it is also shared between router instances in tests. A test-reset helper would
  keep suites independent.

### What's good
- **Domain:** `history-ops.ts` returns typed errors (`before_current`, `out_of_bounds`, `sole_entry`, …) that carry
  exactly what the UI copy needs. The `startInstantFor` and `editStartInstantFor` rules have DST-gap and future cases.
  `repairHistory` never touches `stageCode` or `notes`. Directions are recomputed for the touched entry and its
  successor.
- **Safety and copy:** the same "Moved to …" copy is used for every direction. Direction is never shown. The guide is
  labeled "General guidance — follow your care team's instructions". The descriptions are the user-approved text, and
  key foods match D1 character-for-character (snapshot test).
- **A11y:** the picker is a radiogroup with native radios. The current stage is disabled and marked with text. "About"
  disclosures use `aria-expanded`/`aria-controls`. The Undo snackbar has `role="status"` and lasts at least 10 s. The
  bounds error is linked to the date field.
- **Privacy:** router state carries only an opaque undo id, never the stage name or notes. E2E covers stage routes in
  `privacy-urls` and axe.
- **Integration:** the 002 placeholders are replaced with the same signatures. `ProgressFrame` lets `/progress/stage`
  share the segment header. The badge, guide row and segment come from the registry. `dietStage.changed` is now typed
  `StageCode`.

## Follow-up (2026-10-25)
Both should-fix items are fixed on `feat/003-diet-stages` (user decisions 2026-10-25). Each fix started with a failing
test. Nits are not addressed (by instruction).

| Item | Fix | Commit | Test |
|---|---|---|---|
| SF-1 — repair only after import | The `diet.repairHistory` reconcile job now runs `repairAfterImport()` on `app.started` as well as `import.completed`. It is idempotent: a valid history gets no writes. A history left broken (closed within the debounce, job failure, other source) is repaired on the next launch. Spec 003 §Behavior and §Technical Design, the plan's Rollback line and ARCHITECTURE §4/§7 record the decision. | `d0abff8` | `reconcile.diet.test.ts`: `app.started` repairs two open entries, and a second run writes nothing; `day.rolledOver`/`network.online` still don't run it |
| SF-2 — no event when Undo empties the history | New domain event `dietStage.cleared` (no payload), emitted after commit when a mutation leaves no live entry (only an Undo of a first stage saved through the change route can). Spec 003 AC11, §Safety and §Technical Design, the ARCHITECTURE §7 events table, spec 009 Triggers/§Technical Design and a note under plan 009-C5 (the goal runner also re-evaluates `diet.stageOrder` goals on `dietStage.cleared`) are updated. | `76fc2d6` | `diet-stage-service.test.ts`: change with no history, then Undo → empty history and exactly one `dietStage.cleared` |

Re-run after the fixes: `npm run lint` (incl. boundary tests, 20/20), `npm run lint:copy` (18 files), `npm run typecheck`,
`npm test` (112 files / 823 tests), `npm run build` (check-dist OK) and Chromium E2E `mobile-390` + `mobile-360`
(116 passed) all pass. WebKit still not run here (user-approved).
