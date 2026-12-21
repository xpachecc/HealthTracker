# Final v1 review — 007 Export/import/delete-all + 012 Food & symptom summary

Date: 2026-11-10 · Reviewer: `code-reviewer` skill (with a short regression-impact section, lighter process per the
user's 2026-11-10 decision) · Scope: `git diff main...HEAD` on `feat/012-food-symptom-summary` (149 files,
+9,234 / −290; plan 007 phases A–E plus plan 012 A1–A3, and the v1 simplification docs) · Intent:
`docs/specs/007-export-import.md`, `docs/specs/012-food-symptom-summary.md`, their plans · Criteria:
`.claude/rules/*.md`

Each finding below was checked against the code, and B-1 was also reproduced with a throwaway Vitest probe on
fake-indexeddb (deleted, not committed).

## Verdict: Changes required

**Re-review (2026-11-10): Approve with nits.** The B-1, SF-1 and SF-2 fixes are verified, and no blocking findings
remain.
- **B-1 (`3831495`):** I re-ran the probe as a throwaway test, against `DataService` with `resetAllData`.
  - With another tab detected, delete-all raises `OtherTabsOpenError`. Nothing starts: the database is still there and
    this tab still works.
  - With an undetected open connection, it raises `DeletePendingError`, and the sheet now says the data will be
    deleted once the other tabs close. When that connection closes, the delete completes and the app reloads to
    `/welcome` once.
- **SF-1 (`a84536c`):** Combine re-plans inside the write transaction. The new suite test covers a local edit made
  after the preview, and that edit is kept.
- **SF-2 (`9e494c4`):** I ran an end-to-end throwaway Combine of an incoming check-in on the same date. Its red-flag
  alert now points at the local row id, and one live check-in remains.

Remaining nit: in the pending state the sheet can still be closed, which leaves this tab running with its database
closed until the deletion completes and the app reloads.

Checks: `npm test` 244 files / 1,955 tests pass; build passes; Chromium E2E (mobile-390, mobile-360) 160/160. The
original findings below are kept for the record.

There is one blocking defect, in "Delete all my data" when the delete is blocked (the developer flagged it as item
(a)). Everything else is in good shape for v1:
- **Replace** clears and rewrites every user table, `changes` and `drafts` in **one** transaction, after a mandatory
  `pre_import` snapshot. Any failure leaves the data unchanged.
- **Combine** uses last-writer-wins on whole rows, tombstones included. It matches foods and custom symptoms by natural
  key, merges daily health by `localDate`, rebuilds the stage timeline when the merged history breaks the invariants,
  and de-duplicates alerts.
- **Undo last restore** first saves the current data as a new `pre_import` backup, so the undo can itself be undone.
- **Golden fixtures** from 001–006 are untouched. Only `v1-full.json` is added, and every golden file goes through the
  import chain and a round trip.
- **The 012 counts** use the same exposure and link rules as the food detail.

### Check results
| Check | Result |
|---|---|
| `npm ci` | OK (npm audit advisories not triaged) |
| `npm run lint` | Pass — 0 warnings; 20/20 boundary tests |
| `npm run lint:copy` | Pass — 19 files |
| `npm run typecheck` | Pass |
| `npm test` | Pass — 243 files, 1,946 tests |
| `npm run build` | Pass — 75 hashed assets; `fflate` is lazy-loaded (chunk check) |
| Chromium E2E `--project=mobile-390 --project=mobile-360` | Pass — 160/160, including `data-transfer.spec` (export, restore, delete all, offline) and `food-summary.spec` |

### Blocking
1. **[src/db/reset.ts:97-110 with src/features/data-transfer/components/DeleteAllSheet.tsx:32-38, :45-47] A blocked
   "Delete all" tells the user nothing was deleted, but the deletion still happens later, and this tab stops
   working.**
   `resetAllData` first closes this tab's connection (`disableAutoOpen`), then calls `db.delete()` and races it
   against a 3 s timer. On timeout it returns `'blocked'` and the sheet shows the AC40 copy, "Close other HealthTracker
   tabs and try again. Nothing was deleted."

   But an IndexedDB `deleteDatabase` request can't be cancelled. It stays pending and completes as soon as the other
   connection closes. Meanwhile this tab's database is closed, so every read and write fails.
   **Failure (reproduced):**
   1. Another connection that doesn't react to `versionchange` is open. Realistically this is a frozen background
      tab, or a tab still running an older bundle.
   2. "Delete all" reports `blocked`. The database still exists, and this tab can no longer read (`ownTabWorks: false`).
   3. The other connection closes, and the database is gone (`existsAfterOtherTabCloses: false`).

   In real use, the user reads "Nothing was deleted" and keeps logging in the other tab or window. Hours later they
   close that tab, and **everything is erased, including the entries made after the message**. `localStorage` and
   caches are not cleared either. This breaks the core "never lose user data" rule: data is lost against what the app
   told the user.
   **Fix (pick one, then align the AC40 copy):**
   - Avoid an un-cancellable delete. Before calling `deleteDatabase`, ask other tabs to close and confirm they did
     (for example a `BroadcastChannel` ping, or a Web Lock held by every open app instance), and only delete when none
     remain. If some remain, report "blocked" without closing this tab's connection.
   - Or treat `blocked` as "deletion pending". Say so truthfully ("Your data will be deleted when other HealthTracker
     tabs are closed"), keep this tab on a locked screen, finish the storage and cache cleanup and the reload when the
     delete completes, and never say "Nothing was deleted".

   Add a test with a non-closing second connection.

### Should fix (prioritised)
1. **[src/application/transfer/import-service.ts:91-147] A Combine plan made at preview time is written later,
   without checking whether rows changed meanwhile.** `inspect()` plans against a snapshot of local data. `commit()`
   writes `plan.writes` with `preserveTimestamps: true` after the user confirms. This can be after an optional backup
   export through the share sheet, which may take minutes. Any local row changed in between is overwritten by the
   plan's version, even if the local one is now newer. Possible writers include a reconcile job on `day.rolledOver`
   (red flags, stage repair, food usage), another tab, or a check-in autosave finishing. This is rare in single-user
   use, but it is a silent lost update.
   **Fix:** re-read the local tables and re-plan inside the commit transaction (cheap). Or abort with "Your data
   changed — review the restore again" when any local `updatedAt` differs from the preview's.
2. **[src/domain/merge/plan.ts:73-95] Combine re-keys an incoming check-in onto the local row's id, but does not
   rewrite references to it.** When both devices have a live check-in for the same date, the winner is written under
   the local id. Incoming alerts (red flags with `relatedType: 'daily_health'`) still point to the incoming id, which
   is never written. Those alerts keep showing (inbox, notice), but they no longer cascade on delete or clear (006
   `removeRow`) and can't be re-homed. Remap `relatedId` for alerts whose related row was re-keyed (as is already done
   for foods and custom symptoms), or let dedup drop them.

### Developer-flagged items
- **(a) A blocked delete still deletes later.** Confirmed. This is Blocking B-1.
- **(b) The 006 red-flag job runs after a restore for the last 3 days.** Assessed as acceptable and as specified.
  `import.completed` was added as a trigger (007 AC26: red flags only within their recency window). Imported alerts
  are written in the same restore, and dedup by `<ruleId>:<localDate>` prevents duplicates. A notice appears only for
  a recent qualifying day without a live alert, which is a legitimate prompt. The job now evaluates every row in the
  window, which also closes 006 SF-1 (the global watermark). Note: reactions are *not* re-evaluated on import. That is
  consistent with "imports never prompt" except the check-in window. Document the asymmetry in the user guide.
- **(c) The "Restored" message is held in memory.** Acceptable. It holds counts only, not health data, URLs or
  storage, and is lost on reload, which only loses a confirmation message. Nit: when a file without a profile lands on
  `/setup/surgery`, the flash is still set and appears on Today only after onboarding finishes, possibly much later.
  Clear it when the landing route isn't `/today`.

### Nits
- [src/features/foods/hooks/useFoodsList.ts:69-72] The Foods list loads every food, meal and reaction on each change
  and summarizes them in one pass. That's fine at v1 volumes; it is the place to optimise if the two-year dataset
  feels slow.
- [src/application/transfer/import-service.ts:126-134] When "Save a backup first" is cancelled, the restore stops
  (`cancelled`). That is correct, but `exportJson` throwing is also reported as "cancelled" rather than "failed".
- [src/repositories/dexie/backups-repository.ts:35-38] `latest(reason)` loads every backup payload (at most 2, but each
  is a full copy of the data) just to read metadata. Use `.orderBy('createdAt').reverse()` with a filter, and only load
  the chosen row's payload when undoing.

## Regression impact (short)
| Area | Dependents | Risk | Notes / coverage |
|---|---|---|---|
| Replace, Combine, Undo restore (`ImportService`, `domain/merge/*`, `ClearingUnitOfWork.clearAll`) | All user tables; `changes` rebuilt; `drafts` cleared on Replace (the preview warns when drafts exist) | **Med** | Atomic, with the `pre_import` snapshot first, and `no_space` stops before any write. Combine has the stale-plan (SF-1) and re-keyed check-in reference (SF-2) gaps. Covered by service tests per AC, the every-golden import chain, and E2E restore. |
| Delete all (`db/reset.ts`, `DataService`) | Whole database, storage, caches | **High** | B-1. Success path covered (E2E, AC41 new `deviceId`). Blocked path tested only for the message, not for the later deletion. |
| Snapshots (`writeSnapshotOpen`, ring of 2 across reasons) | 001 pre-migration recovery; Undo restore | Med | A `pre_import` backup can evict the `pre_migration` one and the other way round (AC37 hides Undo). Each backup is a full copy of the data, so quota pressure matters, and `no_space` is handled. |
| Golden fixtures | 007 importer chain; 001–006 golden tests | Low | Files untouched; `v1-full.json` added; every golden file is imported and round-tripped. |
| `useFoodEvidence` fix | Food detail (004 AC35 linked reactions now real), 012 | Low | Previously the linked list was a stub that always returned nothing, so food detail showed no linked symptoms after 005. Now it filters live reactions whose `mealIds` include the food's live meals. `foodEvidence` applies the rest (not food-related, deleted). |
| 012 counts vs food detail | Foods list "eaten N · symptoms after M", sort by symptoms | Low | Both go through `exposedFoodIds`/`isExposure` (live meal, `percentEaten` absent or > 0, once per meal) and `indexLinkedReactions`/`isFollowedBy` (explicit link, live, not food-related excluded), so N and M equal the detail's `n` and `linked.length`. Groups count once per meal, which follows the 005 impact note. |
| CSV export (RFC 4180 encoder with a formula guard, derived columns) | 007 export only | Low | Unit tests per map. Canonical unit columns use `convert.ts`. |

Recommended regression run: `npm run lint && npm run lint:copy && npm run typecheck && npm test && npm run build` and
`PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers npx playwright test --project=mobile-390 --project=mobile-360`
(`data-transfer.spec`, `food-summary.spec`, plus the 001–006 suites). Before release, also run WebKit locally, and
on a device check: export and share, restore in each mode, Undo, delete-all with a second tab or window open (B-1),
and offline export.

## Follow-up (2026-11-10)
Fixed test-first by `agent-developer` on `feat/012-food-symptom-summary`, one commit each:

| Finding | Commit | Fix | Tests |
|---|---|---|---|
| **B-1** blocked delete-all | `fix(v1-review): delete all checks for other open tabs first…` | New `TabPresence` port + `infra/tab-presence.ts`: every app instance holds a shared Web Lock `healthtracker-open` (still held by frozen background tabs) and answers a BroadcastChannel `healthtracker-tabs` ping (fallback without Web Locks); registered at bootstrap. `DataService.deleteAll` asks first: with other tabs open it throws `OtherTabsOpenError` before touching anything, so this tab's connection keeps working ("Close other HealthTracker tabs, then try again. Nothing was deleted."). If a delete still gets blocked (a tab opened in between), `resetAllData` returns `pending` with a `done` promise: the delete completes when the other connection closes, then storage and caches are cleared and the app reloads to `/welcome`; the sheet says "Your data will be deleted as soon as the other HealthTracker tabs are closed. Close them to finish." and disables its buttons — it never says "Nothing was deleted" once a delete started. Spec 007 AC40/B6/T37, UX §6.12, user guide and EXPORT_FORMAT §4 updated. | `db/reset.test.ts` (fake-timer pending; a real non-closing second connection: pending, then deleted with cleanup once it closes), `infra/tab-presence.test.ts` (locks count, ping fallback, own pings ignored), `data-service.test.ts` (other tabs → reset never called; pending → reload on completion), `DeleteAllSheet.test.tsx` (both messages) |
| **SF-1** stale Combine plan | `fix(v1-review): Combine re-plans inside the commit transaction…` | `writeMerge` re-reads the local tables and runs `planMerge` again inside the `rw` transaction, then writes that plan. The preview plan is only for the preview. | `import-service.merge.test.ts`: a check-in edited after the preview keeps the newer local version; the rest of the file is still combined. Combine perf unchanged (< 8 s). |
| **SF-2** re-keyed check-in references | `fix(v1-review): Combine moves alerts of a re-keyed check-in…` | `mergeDailyHealth` records each incoming id merged onto a local id (whichever row wins); incoming alerts with `relatedType: 'daily_health'` pointing at it are rewritten to the local id with `updatedAt = now` (then de-duplicated as before). | `plan.test.ts`: both winner cases; alert follows; a second Combine is a no-op. |

Small decisions (developer, per the lighter process): Web Locks first, BroadcastChannel only as fallback (300 ms
ping); with neither API available the check reports "no other tabs" (the pending path still tells the truth); the
pending state keeps the sheet open with its buttons disabled rather than adding a separate locked screen. Not changed
(nits / developer-flagged notes left as reviewed): the `/setup/surgery` "Restored" flash, `exportJson` throw reported
as `cancelled`, `latest()` loading payloads, the Foods list one-pass load, and the reaction re-evaluation note for the
user guide.

Checks after the fixes: `npm run lint` pass, `npm run lint:copy` pass (19 files), `npm run typecheck` pass,
`npm test` 244 files / 1,955 tests pass, `npm run build` pass (+ `REQUIRE_DIST=1` script checks), Chromium E2E
(`mobile-390`, `mobile-360`) 160/160.
