# Code review — 001 Project scaffold

Date: 2026-10-24 · Reviewer: `code-reviewer` skill · Scope: `git diff main...HEAD` on `feat/001-project-scaffold`
(267 files, +20,096 / −89; 34 commits, phases A–E) · Intent: `docs/specs/001-project-scaffold.md`,
`docs/plans/001-project-scaffold-plan.md` · Criteria: `.claude/rules/*.md`

Each finding below was checked against the code. The diamond-dependency defect was also reproduced with a throwaway
Vitest case, which was deleted afterwards and not committed.

## Verdict: Approve with nits

There are no blocking findings. The data-safety paths (strict schemas, stamping by the base repository, the change log
written in the same transaction, tombstones, the pre-migration snapshot and recovery export) are correct and tested.
The privacy controls (CSP, a precache-only service worker, an ids-only logger and the E2E network guard) hold up. All
checks pass. The four High-priority "Should fix" items are latent today: no 001 code path triggers them. Fix each one
before the spec that first depends on it (shown in brackets).

### Check results
| Check | Result |
|---|---|
| `npm run lint` (ESLint + `lint-boundaries.test.ts`) | Pass — 0 warnings; 20/20 boundary fixture tests |
| `npm run lint:copy` | Pass — 18 files scanned |
| `npm run typecheck` | Pass |
| `npm test` | Pass — 56 files, 310 tests (the stack traces in the output come from deliberate error-boundary tests) |
| `npm run build` | Pass — `check-dist` OK; JS 402.9 kB (124.6 kB gzip); precache 10 entries / 417.7 KiB |
| `npx playwright test --project=mobile-390 --project=mobile-360` (Chromium) | Pass — 32/32 (the `test.fail()` network-guard case reports as an expected failure) |
| AC4 (a real GitHub Actions run) | Not verified: still open in the spec, because no PR has run yet |

### Blocking
None.

### Should fix
1. **[src/application/modules/module-registry.ts:37-41] Shared deps are wrongly reported as disabled ("diamond" bug).**
   `isEnabled` passes a single `visiting` set into every dependency check and never removes ids from it. A module that
   is reached twice therefore looks like a cycle and returns `false`.
   **Failure:** definitions `meals` (required), `reactions` (`dependsOn: ['meals']`) and `goals`
   (`dependsOn: ['meals','reactions']`). Then `isEnabled('goals') === false`, even though both dependencies are
   enabled. Reproduced: expected `goals: true`, received `false`. Goals would vanish from nav, routes, segments and
   event handlers with no error.
   **Fix:** track the recursion path, not every module visited. Either delete the id after the dependency checks, or
   copy the set for each branch. Add a test for the diamond and chain cases.
   [before 009; ARCH §5 also expects goals to depend on *any* metric module, see the impact report]
2. **[src/db/open.ts:112-120, src/app/bootstrap.tsx:67-85] A failed pre-migration snapshot leaves the user without an
   export.** `beforeUpgrade` / `writeSnapshot` runs outside the `try`, so its errors are not wrapped in
   `DatabaseUpgradeError`.
   **Failure:** the first real upgrade (v1→v2) runs on a nearly full device. The snapshot duplicates every user table,
   so `QuotaExceededError` is likely. Bootstrap then shows the generic "Something went wrong… [Reload]" screen, and
   each reload hits the same failure. The data is intact, but there is no **Export copy** path. AC15 only tests an
   upgrade that throws, not a snapshot that throws.
   **Fix:** map snapshot failures to a distinct error, for example `SnapshotFailedError`, and show the RecoveryScreen
   (`readRecoveryEnvelope` still works because nothing was upgraded). Decide with the architect whether to continue
   the upgrade without a snapshot. Add a test.
   [before the first Dexie bump]
3. **[src/app/App.tsx:16-20] The router is rebuilt whenever the set of enabled modules changes, and the old router is
   never disposed.** `useMemo(() => createAppRouter(...), [key])` creates a new `createBrowserRouter`, but
   `router.dispose()` is never called. The old router's history (popstate) listener stays attached, and the whole
   route tree remounts.
   **Failure:** in spec 002, completing setup or toggling Ostomy/Bowel in Preferences changes `enabled()`. The open
   screen remounts, local component state is lost (only `useDraft` content survives), and each toggle leaks one more
   router that still reacts to Back/Forward.
   **Fix:** dispose the previous router in an effect cleanup. Better: build the route table once from
   `registry.all()` with flag-on modules, and gate each module route with an `isEnabled` element, so runtime toggles
   never rebuild the router.
   [before 002]
4. **[src/repositories/dexie/base-repository.ts:51-53 with src/repositories/dexie/unit-of-work.ts:18-20] A
   `UnitOfWork.run` scope must list `changes` by hand.** Each repository write opens a nested transaction over
   `[table, changes]`. If the caller's scope leaves out `changes`, Dexie rejects the write ("Table changes not included
   in parent transaction"). `SettingsService` remembers it (`['settings','changes']`), but nothing enforces it.
   **Failure:** a future `MealService` runs `uow.run(['meals','foods'], …)`. Every save then fails at runtime, and only
   if a test covers that service.
   **Fix:** make `DexieUnitOfWork.run` always add `changes`, or type the scope so it must include it.
   [before 003/004]
5. **[src/repositories/dexie/base-repository.ts:104,118] `softDelete` and `restore` validate the stored row against
   the *current* schema.** Once an owner spec adds a required field, any older row without it can no longer be
   deleted or restored (ZodError). Older rows also keep their old `schemaVersion` after a tombstone write.
   **Fix:** state in the repository contract that every required field added later needs a Dexie upgrade backfill or a
   schema `.default()`. Optionally validate only the metadata patch on these two paths. Add a test that loads an
   older-shape row. [policy for 002–009]
6. **[src/repositories/dexie/base-repository.ts:131-132] With `preserveTimestamps: false`, `bulkUpsert` keeps an
   existing tombstone when the incoming row is live.** `stamp()` copies `existing.deletedAt`, and the code only
   overrides it when the incoming row is itself deleted.
   **Failure:** in a merge import (spec 007), an entry deleted locally but live in the file stays deleted, whatever its
   `updatedAt`. That may be intended, but it is undocumented and untested.
   **Fix:** spec 007 decides the rule (LWW per ADR-0006 / `domain/merge/lww.ts`). Until then, document the behavior and
   add a test. [007]
7. **[src/application/reconcile.ts:58-70] Runs for different triggers can overlap.** The debounce is per trigger, so
   `app.started` and `network.online` (or `day.rolledOver`) arriving close together run the same job concurrently.
   The spec says jobs run "sequentially".
   **Fix:** chain each `execute` onto one shared queue promise. [before 009's goal runner]
8. **[src/ui/DateTimeField.tsx:26] "Yesterday" is computed as now minus 24 h, which is wrong on DST days.**
   **Failure:** at 00:30 on 2026-03-09 in America/New_York (after the 23-hour Sunday), an entry from Sunday 20:00 shows
   as "Mar 8, 8:00 PM" instead of "Yesterday 8:00 PM". There is a similar edge after the 25-hour day.
   **Fix:** compare calendar days (`localDateOf` and a day-diff in `domain/dates/`). Add DST cases to
   `DateTimeField.test.tsx`. [before 004]

### Nits
- [src/features/settings/components/MoreScreen.tsx:2-5, src/features/_shared/useDraft.ts:4] Features import
  `app/providers`, `app/shell/ScreenHeading` and `app/pwa/*` (9 imports). Lint allows it, but `app` already imports
  `features`, so this is a two-way coupling. There is no runtime cycle yet because `providers.tsx` imports `services`
  type-only. Consider moving `useServices` / `ScreenHeading` to a neutral module.
- [test/e2e/fixtures.ts:33] The guard uses `page.route`. Playwright documents that requests handled by a service
  worker can bypass `page.route`. The specs that register the SW (`offline`, `update`) may be less guarded than
  intended. Consider `context.route`, or `serviceWorkers: 'block'` for specs that don't need the SW. (Plausible, not
  reproduced.)
- [src/infra/storage-persist.ts:20] A rejected `persist()` promise is cached in `requested`, so every later
  `request()` rejects too.
- [src/application/modules/module-registry.ts:59-61] `void refresh()`: a failing `loadState` becomes an unhandled
  rejection, and the registry keeps stale state.
- [src/features/settings/components/About.tsx:22] `licenses.json` is deliberately not precached, so About shows
  "Licenses unavailable" offline. Either accept this or precache that one static file.
- [src/db/reset.ts:20-22] When other tabs are open, `db.delete()` triggers their versionchange handler. Those tabs then
  show "A newer version is open", which is the wrong copy for "Delete all my data". Spec 007 should pass a reason.
- [src/ui/ScalePicker.tsx:32-38] When the picker is unset, pressing ArrowRight on the initial tab stop (0) selects 1
  directly. Consider selecting the focused cell first.
- [src/app/lifecycle.ts:29-36] `day.rolledOver` fires only on `visibilitychange`. An app left open across midnight
  doesn't roll over until it is hidden and shown again. This matches AC41, but 009 should know.
- `app.resumed` is in the event union but never emitted. This is a plan-documented spec gap, and 009 needs it.

### What's good
- **Data safety:** strict Zod schemas on every write. Exactly one change row per write, in the same transaction
  (AC11/AC12 tested, including abort). Soft delete only, with `includeDeleted` honored everywhere. The singleton id is
  enforced. The snapshot keeps the newest 2 backups and is taken before the upgrade, through a raw versionless open.
  Recovery reads raw and never writes. A failed upgrade leaves the old DB readable, tested with a v0→v1 fixture chain.
- **Privacy:** the CSP is identical in the meta tag and in `_headers` (plus `frame-ancestors`), and build tests check
  it. The service worker precaches build assets only, with no runtime routes (AC29 test). The bundle URL scan passes.
  The dev logger accepts only `{event, ids}`. Events carry ids and dates only. Error screens never render details.
  Titles are static.
- **Boundaries:** ESLint zones plus failing fixtures cover every row of the spec's table. `domain/` is pure, with no
  `Date.now`, `new Date()`, `window` or `fetch`. There is no `any`, and no unexplained `!`.
- **A11y:** focus moves to the h1 on route change. The Sheet traps focus and returns it. Radiogroup semantics, ✓ plus
  a fill change (not color alone), 44–48 px targets (E2E-measured at 360 and 390 px), reduced-motion fallbacks and a
  live region.
- **Tests:** they follow `testing.md`: fake-indexeddb, `FixedClock`, events asserted after commit, DST and date-line
  cases in `local-date.test.ts`, and the draft debounce tested with fake timers.

## Follow-up (2026-10-24)
The 8 "Should fix" items were fixed on `feat/001-project-scaffold` (user decision), one commit each. Defect fixes
only: no spec behaviour changed and the nits were not touched. Each code fix started with a test that failed first.

| # | Item | Commit | Status |
|---|---|---|---|
| 1 | Shared deps ("diamond") wrongly disabled | `8e12460` | Fixed: `isEnabled` tracks the recursion path; diamond, chain and cycle tests |
| 2 | Failed pre-migration snapshot left no export | `fb30914` | Fixed: `SnapshotFailedError` is raised before any upgrade (the upgrade never runs without a snapshot); bootstrap shows the RecoveryScreen. Still open for the architect: whether an upgrade may ever continue without a snapshot. Current behaviour keeps the "snapshot before any upgrade" rule |
| 3 | Router rebuilt and leaked on module changes | `f443b79` | Fixed: the router is built once from flag-on modules; module routes are gated at runtime (`ModuleRouteGate`, disabled → `/today`); disposed on unmount |
| 4 | `UnitOfWork.run` had to list `changes` | `458be79` | Fixed: `DexieUnitOfWork` always adds `changes` |
| 5 | softDelete/restore validate against the current schema | `c36d179` | Resolved by contract: `Repository` doc states that later-required fields need a `.default()` or a Dexie backfill. Characterization tests cover both cases; they passed before the change, because only documentation changed. The optional relaxation of validation was not done, since it would change the spec rule "validates with the entity Zod schema" |
| 6 | `bulkUpsert` keeps a local tombstone over a live row | `687f9c1` | Documented as provisional in the `Repository` contract and tested (characterization); spec 007 decides the merge rule |
| 7 | Reconcile runs could overlap across triggers | `9213475` | Fixed: one shared queue for all triggers |
| 8 | "Yesterday" wrong on DST days | `ed82d5c` | Fixed: compares against the previous calendar day; DST tests for spring-forward and fall-back |

Re-run after the fixes: `npm run lint` pass · `npm run lint:copy` pass · `npm run typecheck` pass · `npm test` 58 files /
325 tests pass · `npm run build` pass (check-dist OK; build checks 14/14 with `REQUIRE_DIST=1`) · Chromium E2E
(`mobile-390` + `mobile-360`) 32/32 with no retries.
