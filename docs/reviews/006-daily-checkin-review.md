# Code review — 006 Daily check-in

Date: 2026-11-03 · Reviewer: `code-reviewer` skill · Scope: `git diff main...HEAD` on `feat/006-daily-checkin`
(91 files, +6,303 / −123; 25 commits, phases 0 and A–E) · Intent: `docs/specs/006-daily-checkin.md`,
`docs/plans/006-daily-checkin-plan.md` · Criteria: `.claude/rules/*.md`

Each finding below was checked against the code, and SF-1 and the revive nit were also reproduced with one throwaway
Vitest probe (deleted, not committed).

User decisions respected (not findings):
- The accepted plan defaults: a 2-day reconcile window, no delete UI for check-ins, minimal Journal contributions.
- C5 fever re-homing (2026-10-27): a reaction's red-flag alert moves to the same day's qualifying check-in.
- The AC2 tap count follows UX F7.

The golden file `v1.json` is untouched. 006 rows are in a new `v1-006.json`, which follows the 005 review.

## Verdict: Approve with nits

There are no blocking findings. All check-in red flags use the 005 static catalogue:
- thresholds come only from `RED_FLAG_THRESHOLDS`;
- fever is compared in the stored unit (38.0 °C, or 100.4 °F, which is the same boundary at 0.1 steps);
- runs are keyed on their first date;
- missing data never counts as evidence;
- the recency guard is `today − 2`.

Dedup is shared with reactions through the new `writeRedFlagHits`. Autosave never evaluates or emits. `finish` runs
on Done, on route leave and when the app is hidden. Re-homing between reactions and check-ins works in both
directions, closing 005 SF-1 for the cross-entity case. `upsertByLocalDate` keeps one live row per date inside a
single read-write transaction. The fluid override takes precedence through the shared `effectiveFluidMl`. One
should-fix concerns the reconcile safety net.

### Check results
| Check | Result |
|---|---|
| `npm ci` | OK |
| `npm run lint` | Pass — 0 warnings; 20/20 boundary tests |
| `npm run lint:copy` | Pass — 19 files |
| `npm run typecheck` | Pass |
| `npm test` | Pass — 205 files, 1,645 tests |
| `npm run build` | Pass |
| Chromium E2E `--project=mobile-390 --project=mobile-360` | Pass — 150/150, including `checkin.spec` (6 taps, reload during autosave, a past day from Journal), `checkin-offline.spec`, axe on the check-in form, and the expected-fail network-guard self-test |

### Blocking
None.

### Should fix
1. **[src/application/daily-health/checkin-reconcile.ts:32-36 with daily-health-service.ts:190] The reconcile skips
   rows using one global "last evaluated" time, so a date that was never finished can be skipped for good.** Every
   `finish`/`evaluateOnly` sets the single `meta.lastCheckInEvalAt` to now. Reconcile then skips every recent row with
   `updatedAt ≤ lastEvalAt`, whichever date was evaluated.
   **Failure (reproduced):**
   1. An autosave writes yesterday's temperature of 38.6 °C, and `finish` for yesterday doesn't complete (the app is
      killed before the hidden event, or `finish` threw, for example `StorageFullError`).
   2. Before the next `app.started` or `day.rolledOver`, today's check-in is finished. That moves the watermark past
      yesterday's `updatedAt`.
   3. Reconcile runs and skips yesterday.

   Result: no fever alert is ever created for yesterday, although AC28 says a qualifying edit to yesterday is
   evaluated.

   The window is narrow (after a kill, reconcile normally runs before the user can finish another date), but this is
   exactly the safety net AC27 relies on.
   **Fix:** track evaluation per date (`meta.checkInEvaluatedAt[localDate]`, or compare against a per-row field), or
   have reconcile evaluate every recent row unconditionally. That is cheap: at most 3 rows, and the alerts are
   deduplicated. Add a test.
2. **[src/application/modules/module-registry.ts:59-61] (the developer's reported risk) A failed settings-triggered
   refresh is never handled.** `onStateChange` calls `void refresh()`. If `loadState` rejects (for example
   `DatabaseClosedError` because the database was closed by the stale-tab `versionchange` handler or by 007's
   "Delete all my data" right after a `settings.updated` or `profile.updated`), the promise rejection is unhandled.
   The browser prints "Uncaught (in promise) DatabaseClosedError", and the registry keeps its previous state.
   **Assessment:** low user impact. No health data is in the error. The tab is unusable after a close anyway (stale
   notice or reload). Nothing renders differently because the state is not updated. But it is a silent failure path,
   and the 006 test-harness change (`dispose()` now awaits `modules.refresh()` and RTL cleanup before
   `db.close()`) only avoids the race in tests. It doesn't cover the app.
   **Fix:** `refresh().catch(() => log({ event: 'module_refresh_failed' }))`, plus a registry unit test with a
   rejecting `loadState`. When 007 builds "Delete all my data", have it close the DB only after pending service work
   has finished.

### Nits
- [src/application/daily-health/daily-health-service.ts:140, :241-251] Reviving a date whose check-in was cleared
  (AC5) restores the alerts deleted with it, even though the revived row starts from the patch alone. Probe: a fever
  alert for 38.9 °C comes back live after the user cleared every field and then set only mood. This matches the
  "edits keep alerts" policy (an in-place edit would have kept the alert too), but a fresh start after clearing reads
  oddly. Consider restoring alerts only through `restore()` (Undo).
- [src/application/daily-health/daily-health-service.ts:258-287 with red-flag-rules.ts] Re-homing for
  `redflag.no_bm_gas` looks for candidates on the *run-start* date and evaluates that date on its own. A 3-day run
  starting there can only qualify if the run began two days earlier. So run alerts in practice never re-home: they
  are kept on edit and deleted when their row is cleared. Removing a middle day of a longer run can leave a new
  qualifying run without an alert until the next `finish` in the recency window. This is acceptable, but document it,
  or key run candidates on the run's last date.
- [src/application/daily-health/daily-health-service.ts:181, checkin-hits.ts:312] Every `finish` and every re-homing
  loads *all* check-in rows since `0001-01-01`. That is about 730 rows after two years, read up to 3 times per finish.
  It is cheap today. Keep the look-back unbounded only if long runs need it: the run start (the dedup key) can be any
  number of days back. If so, say that in a comment, or stop the backward walk at the first day that doesn't qualify
  (it already does), and load rows newest first, page by page.
- [src/app/shell/JournalScreen.tsx] `/journal` without a date still shows only the empty state. Days are reachable
  only by URL or from contributions, which is the accepted "minimal Journal" default. Make sure 007/010 don't assume
  a Journal day list exists.

### What's good
- **Single source for red flags:** `writeRedFlagHits` is shared, and the 005 `ReactionService` now uses it. Message
  keys `redflag.fever.temperature`, `severe_pain.checkin`, `no_bm_gas` and `no_output_gas` are added to the
  exhaustive templates. The static provider type still guards `kind: 'red_flag'`.
- **Data:** a strict `DailyHealth` schema that needs at least one measure. Units are stored as entered, and
  conversions exist only in `domain/units/convert.ts` (`toKg`, `toCelsius`, fl oz ↔ ml). Clearing every field
  soft-deletes the row and its alerts. Future dates are refused. `tz` is kept from creation.
- **UX and safety:** scales are unset by default, there is no "Not sure" option, and no copy mentions missed days
  (AC33). The notice reuses the 005 component and shows on landing. Axe passes on the check-in form.
- **Tests:** rule tables at the boundaries, run start and break cases, re-homing in both directions, a property-style
  test of one row per date, `v1-006.json` round trip, and E2E for the 6-tap path, reload during autosave, a past day
  from Journal, and offline.

## Follow-up (2026-11-03)
Both Should-fix items are fixed, each test-first, with no spec behaviour change. Nits are left as they are.

| Finding | Commit | Change |
|---|---|---|
| SF-1 — reconcile could skip a date whose finish never ran | `57cfb35` `fix(006-review): check-in reconcile re-checks every date of the window (SF-1)` | `reconcileCheckIns` now evaluates every live check-in row of [today − 2, today] on each `app.started` / `day.rolledOver` run (at most 3 rows) instead of only rows newer than the single `meta.lastCheckInEvalAt` watermark. Existing dedup keys keep it idempotent: no duplicate Alerts and no events. `lastCheckInEvalAt` remains bookkeeping only. AC27/AC28 outcomes are unchanged, so no spec edit is needed. Tests: the reproduced scenario (yesterday autosaved at 38.6 °C, today finished, then reconcile → fever Alert for yesterday). The old "skip unchanged rows" test now asserts that a re-evaluation creates nothing. |
| SF-2 — unhandled rejection when a settings/profile-triggered registry reload fails | `66479da` `fix(006-review): catch and log failed module-registry reloads (SF-2)` | `createModuleRegistry` takes an optional `log` (wired to `env.log` in `app/services.ts`). On `profile.updated` / `settings.updated`, a failing `loadState` (for example `DatabaseClosedError`) is caught and logged as `{ event: 'module_refresh_failed' }` (no data), and the registry keeps its previous state. Test: a registry unit test with a rejecting `loadState` asserts no unhandled rejection, one log entry per event and an unchanged state. The note for 007 "Delete all my data" (close the DB only after pending service work) still stands. |

Re-run after the fixes: `npm run lint` pass · `npm run lint:copy` pass · `npm run typecheck` pass · `npm test` 1,647/1,647
(205 files, no unhandled errors) · `npm run build` pass · Chromium E2E `--project=mobile-390 --project=mobile-360`
150/150.
