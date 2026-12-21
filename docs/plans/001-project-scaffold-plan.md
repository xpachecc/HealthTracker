# Plan — 001 Project scaffold
Spec: docs/specs/001-project-scaffold.md · Branch: feat/001-project-scaffold · Release: v1 · Estimate: 7 sessions · Status: In review
Depends on: — (first spec; every later plan 002–011 depends on this one)

## Approach
Greenfield repo: start with the toolchain and enforced layer boundaries so every later commit is checked from day one,
then build the storage foundation (Zod common schemas → Dexie v1 with all 16 tables → base/singleton/meta/draft
repositories → open/snapshot/recovery), then the application core (event bus, feature flags, module registry,
`SettingsService`, reconcile + lifecycle, `useDraft`, storage-persist). The app shell (tokens, shared `ui/` components,
router with guards, bottom nav, Quick-add sheet, More/Preferences/About, PWA update flow, CSP) comes on top, and the
plan closes with build-artifact checks, E2E (shell, offline, network guard, update) and docs. No user-facing health
feature is built; screens beyond Preferences are placeholders/empty states. `src/db` and the export envelope are touched
here, so phase B is **high-risk** and gets the heaviest integration testing.

## Progress
| Phase | Tasks | Done |
|---|---|---|
| A — Toolchain, boundaries & CI | 5 | 5 |
| B — Schemas, Dexie v1 & repositories (high-risk: `src/db`, export envelope) | 8 | 8 |
| C — Application core | 6 | 6 |
| D — App shell, UI kit & PWA | 7 | 7 |
| E — Build checks, E2E & docs | 3 | 3 |

## Phase A — Toolchain, boundaries & CI
Goal: a clean checkout installs, lints, typechecks, tests and builds; layer violations fail lint · Exit criteria:
`npm ci && npm run lint && npm run typecheck && npm test && npm run build` exit 0; `scripts/lint-boundaries.test.ts`
and `scripts/check-config.test.ts` green; CI workflow present; AC3–AC8 checked in spec.

- [x] 001-A1 — Initialise Vite + React 18 + TS strict project and npm scripts
  - Files: `package.json`, `package-lock.json`, `tsconfig.json`, `tsconfig.node.json`, `vite.config.ts` (React plugin only for now), `index.html`, `src/app/main.tsx`, `src/app/App.tsx`, `.prettierrc`, `.prettierignore`, `.gitignore`, `.env`, `.env.test`, `scripts/check-config.test.ts`
  - Do: install the runtime and dev dependencies listed in spec §Technical Design (pinned via lockfile); add every npm script from the spec table (`dev, build, preview, test, test:watch, test:e2e, lint, lint:copy, typecheck, format, ci`); tsconfig with `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`; `.env` sets `VITE_FLAG_EXERCISE|GOALS|REPORTS|AI_NOTES=0`.
  - Tests: unit `scripts/check-config.test.ts` asserts the three tsconfig flags and (after A2) ESLint `no-explicit-any: error`, `no-console: error`.
  - Satisfies: AC1 (partial — build succeeds), AC3
  - Note: `scripts/gen-licenses.mjs` added as a no-op placeholder (exits 0) so the spec's `build` script runs; 001-D5 replaces it as planned (user decision, option b).
  - Note: versions (user-accepted): ESLint 8.57.1 (legacy `.eslintrc.cjs` without flat-config flag), `license-checker-rseidelsohn` 4.4.2 (5.x needs Node 24/npm 11), latest Vite 8.3 / Vitest 5.0 / `@vitejs/plugin-react` 6 / `vite-plugin-pwa` 2.0 with React 18.3, `@playwright/test` 1.63.0 (matches installed Chromium), jsdom 27.4, `@testing-library/jest-dom` 6.10; requires Node ≥ 22.12.
  - Note: single TS project — `tsconfig.json` holds the flags and includes `src`, `test`, `scripts` and root configs; `tsconfig.node.json` is editor-only (a project reference cannot be checked by `tsc -b --noEmit`, TS6310).
- [x] 001-A2 — Folder layout and ESLint boundary zones
  - Files: `src/{app,features,application,domain,repositories/dexie,db/versions,infra,ui,test/{fixtures/db,fixtures/export,factories,generators,utils,perf}}/`, `src/features/<15 features>/{index.ts,strings.ts}`, `.eslintrc.cjs`
  - Do: create the ARCH §4 tree (empty `index.ts` + `strings.ts` per feature: onboarding, profile, diet-stages, meals, foods, reactions, daily-health, ostomy, exercise, goals, reports, alerts, ai-notes, settings, data-transfer); `.eslintrc.cjs` with typescript-eslint, react-hooks, jsx-a11y, `import/no-restricted-paths` zones exactly per spec boundary table, `no-restricted-imports` (dexie only in `src/db/**` + `src/repositories/dexie/**`; domain packages limited to `zod`, `date-fns`, `@date-fns/tz`), `no-restricted-globals` (`fetch`, `window`, `localStorage`) and `no-restricted-syntax` (`Date.now()`, zero-arg `new Date()`) for `src/domain/**`, `no-explicit-any: error`, `no-console: error`.
  - Tests: covered by A3 fixtures; `check-config.test.ts` extended for the two rule levels.
  - Satisfies: AC3, AC5, AC6, AC7, AC8
  - Note: empty layer folders carry a `.gitkeep` so git tracks them; per-feature zones are generated from the folders in `src/features/`; the domain package allowlist uses a `no-restricted-imports` gitignore pattern (`/[a-zA-Z0-9@_]*` then re-allow `zod`, `date-fns`, `@date-fns/tz`).
- [x] 001-A3 — Boundary lint fixtures and runner
  - Files: `eslint-fixtures/{domain-imports-dexie.ts, domain-imports-react.ts, domain-imports-app-layer.ts, domain-date-now.ts, domain-new-date.ts, domain-window-fetch.ts, feature-cross-import.ts, feature-index-import.ts (allowed), dexie-outside-db.ts, application-imports-db.ts, application-imports-infra.ts, application-imports-feature.ts, ui-imports-repo.ts}`, `scripts/lint-boundaries.test.ts`
  - Do: runner uses the ESLint Node API with the project config, linting each fixture as if located at its target path (`filePath` override); expects ≥ 1 error from the named rule on forbidden fixtures and 0 on allowed ones; exclude `eslint-fixtures/` from the main `eslint .` pass.
  - Tests: the runner itself (part of `npm run lint`).
  - Satisfies: AC5, AC6, AC7, AC8
  - Note: the runner lints fixtures inside a temporary mirror of the `src/` tree (under `node_modules/.tmp`, with stub import targets and the project config's zones anchored there), because `import/no-restricted-paths` silently skips imports it cannot resolve (user-accepted). `dexie-outside-db.ts` is also linted at `src/db/**` and `src/repositories/dexie/**` as allowed cases. Added dev dependency `@types/eslint@8.56.12` (ESLint 8 ships no types).
- [x] 001-A4 — Vitest, Playwright and E2E network guard harness
  - Files: `vitest.config.ts`, `playwright.config.ts`, `test/e2e/fixtures.ts`, `test/e2e/smoke.spec.ts`
  - Do: Vitest with jsdom for `src/features/**` + `src/ui/**` + `src/app/**/*.tsx` and node elsewhere, `setupFiles: ['fake-indexeddb/auto', '@testing-library/jest-dom/vitest']`, coverage-v8; Playwright projects `mobile-390` (390×844) and `mobile-360` (360×740) on Chromium + WebKit, `webServer: npm run preview`; `fixtures.ts` extends `test` with a `page.route('**/*')` guard that fails on any non-app origin, plus an axe helper (`@axe-core/playwright`, serious/critical = fail).
  - Tests: E2E `smoke.spec.ts` loads `/` under the guard.
  - Satisfies: AC2 (harness), AC34 (guard)
  - Note: Playwright project names (user-accepted): Chromium `mobile-390` / `mobile-360`, WebKit `webkit-mobile-390` / `webkit-mobile-360`. WebKit could not be installed in the build workspace (download failure), so only the Chromium projects were run here (2/2 passed); the WebKit projects run on the user's Mac. Vitest uses two projects (`dom` = jsdom, `node`). Added dev dependency `playwright-core@1.63.0` so `@axe-core/playwright` shares the pinned Playwright version.
- [x] 001-A5 — Copy lint and CI workflow
  - Files: `scripts/lint-copy.mjs`, `scripts/lint-copy.allowlist.json`, `scripts/lint-copy.test.ts`, `.github/workflows/ci.yml`
  - Do: copy lint scans every `src/**/strings.ts`, `src/domain/alerts/messages.ts`, `src/domain/correlation/wording.ts` for the 000 G-AC14 banned words (word-boundary, case-insensitive) with a reviewed allowlist; CI job on pull_request: `npm ci`, `lint`, `lint:copy`, `typecheck`, `test -- --coverage`, `build`, `npx playwright install --with-deps chromium`, `test:e2e --project=mobile-390` (Chromium), fail-fast on any step.
  - Tests: unit `lint-copy.test.ts` (banned word in a temp strings file fails; allowlisted sentence passes); CI intentional-failure dry run documented in PR.
  - Satisfies: AC4
  - Note: copy lint skips `src/domain/alerts/messages.ts` and `src/domain/correlation/wording.ts` until they exist (user-accepted); the allowlist starts empty (`{text, reason}` entries); `lint-copy.test.ts` runs the CLI against temp trees via `--root` / `--allowlist`.
  - Note: the CI "intentional-failure dry run documented in PR" could not be done in the build workspace (no GitHub/PR access). The workflow was reviewed and its YAML parsed; every step runs locally and passes. Still to do: open a PR with one step failing on purpose, confirm the workflow fails, and record the result in the PR.

## Phase B — Schemas, Dexie v1 & repositories (high-risk)
Goal: `healthtracker` DB v1 with all tables, metadata stamping and change log, singletons, drafts, snapshot/recovery ·
Exit criteria: `npm test` green incl. `db/*.test.ts` and `repositories/dexie/*.test.ts`; fixtures
`v1-empty.json` + `v1-minimal.json` committed; AC9–AC16 (data side), AC26, AC37 checked.

- [x] 001-B1 — Common Zod schemas, units reference, settings, entity stubs, export envelope
  - Files: `src/domain/schemas/{common.ts, settings.ts, patient-profile.ts, diet-stage-entry.ts, food.ts, meal.ts, reaction.ts, custom-symptom.ts, daily-health.ts, exercise-session.ts, goal.ts, alert.ts, export-envelope.ts, index.ts}`, `src/domain/reference/units.ts`, `src/domain/settings/default-units.ts`, `src/domain/dates/local-date.ts`, matching `*.test.ts`
  - Do: `Uuid`, `Instant`, `LocalDate` (regex + calendar validity), `IanaTz`, `Score10`, `Code`, text-limit helpers, `BaseEntitySchema` (strict); `SettingsSchema` per DATA_MODEL §3.2 with `theme` default `'system'` (no `dayCounters` — spec 002); entity stubs = `BaseEntitySchema` placeholders finalised by owner specs; `ExportEnvelopeV1Schema`; `defaultUnitsFor(locale)` (`en-US` → lb/f/fl_oz/mi, else kg/c/ml/km); `localDateOf(instant, tz)` via `Intl`.
  - Tests: unit — LocalDate rejects `2026-02-30`; strict schemas reject unknown keys; settings without `theme` parses to `'system'`; `defaultUnitsFor` for `en-US`/`de-DE`; `localDateOf` across midnight and DST.
  - Satisfies: AC10 (shape), AC26 (defaults), AC2 (domain test)
  - Note: `Settings.units` has no schema default (its default depends on the locale, so it is always written when the row is created); `firstDayOfWeek` is optional (absent = device locale), since DATA_MODEL gives no fixed default. Other settings defaults come from the schema. The profile stub carries the fixed singleton id `"patient-profile"`; the other stubs are `BaseEntitySchema`. `MODULE_IDS` and `USER_TABLE_NAMES` are defined in `domain/schemas` (settings / export-envelope).
  - Note: `.eslintrc.cjs` gained an override so `src/domain/**/*.test.ts` may also import `vitest` (domain tests could not lint otherwise).
- [x] 001-B2 — Ports, browser adapters and test clock
  - Files: `src/application/ports/{clock.ts, ids.ts, ai-stage-note-client.ts, secret-store.ts, file-sink.ts}`, `src/infra/{system-clock.ts, crypto-ids.ts}`, `src/test/utils/FixedClock.ts`, `src/infra/system-clock.test.ts`
  - Do: `Clock { now(); tz() }`, `IdGenerator { uuid() }`; AI/secret/file-sink are interface-only (impl in 011/007); `FixedClock` with `advance(ms)` and settable tz.
  - Tests: unit — system clock returns resolved IANA tz; FixedClock advance.
  - Satisfies: AC11 (prerequisite), AC41 (prerequisite)
  - Note: interface shapes for the AI client, secret store and file sink copied from specs 011/007; `StageCheckInput` is declared in the port file until spec 011 adds the domain schema. The test file also covers `cryptoIds` and `FixedClock.set`.
- [x] 001-B3 — `HealthDb` and Dexie v1 stores
  - Files: `src/db/database.ts`, `src/db/versions/v1.ts`, `src/db/database.test.ts`
  - Do: `class HealthDb extends Dexie` with name parameter (default `DB_NAME = 'healthtracker'`), `version(1).stores(stores)` exactly per spec §Data; no upgrade fn.
  - Tests: integration (fake-indexeddb) — opened DB is version 1 with exactly 16 tables; each `table.schema` primKey/indexes equal the `stores` strings.
  - Satisfies: AC9
  - Note: infrastructure row types (`ChangeRow`, `MetaValues`, `DraftRow`, `SecretRow`, `BackupRow`) live in `db/database.ts`; table properties use `declare` so ES2022 class fields don't overwrite Dexie's tables. The test also reads the schema back from disk with a version-less Dexie.
- [x] 001-B4 — Repository types, UnitOfWork and base repository
  - Files: `src/repositories/types.ts`, `src/repositories/dexie/{unit-of-work.ts, base-repository.ts, base-repository.test.ts}`
  - Do: `Repository<T>` per ARCH §11.2 (`get, getMany, put, softDelete, restore, bulkUpsert({preserveTimestamps}), all`) with `includeDeleted` option on reads; base repo validates with the entity Zod schema, stamps `createdAt` (insert only), `updatedAt = clock.now()`, `tz`, `schemaVersion`, writes one `changes` row `{entity, entityId, op, at, deviceId}` in the caller's transaction (`UnitOfWork.run(tables, fn)` wraps `db.transaction('rw', …)`); never hard-deletes; quota errors mapped to `StorageFullError`.
  - Tests: integration with `FixedClock` — put stamps + one change row; second put keeps `createdAt`; softDelete/restore ops; tx that throws after put leaves neither row nor change row; deleted rows excluded unless `includeDeleted`.
  - Satisfies: AC11, AC12, AC13
  - Note: `put` takes the entity without metadata (an explicit `tz` is kept); `deletedAt` changes only through `softDelete`/`restore`; the change row's `entity` is the table name; `SingletonRepository<T>`, `StorageFullError` and `EntityNotFoundError` are declared in `repositories/types.ts` so application code can use them without importing Dexie code.
- [x] 001-B5 — Singleton, settings, meta and draft repositories
  - Files: `src/repositories/dexie/{singleton-repository.ts, settings-repository.ts, meta-repository.ts, draft-repository.ts}` + tests
  - Do: `SingletonRepository<T>` (fixed id; `get()` returns `undefined` until created, settings returns defaults); `put` with any other id rejects with a validation error and writes nothing; `MetaRepository.get/set` typed keys (`deviceId`, `dbCreatedAt`, `storagePersisted`, `migrationLog`); `DraftRepository.get/put/delete` `{key, formId, data, updatedAt}` — not change-logged.
  - Tests: integration — wrong-id put rejected with zero rows/changes; draft put/delete; meta round-trip.
  - Satisfies: AC14, AC35 (storage part)
  - Note: the wrong-id rejection is a `ZodError` thrown before any transaction; `SettingsRepository` takes the device locale and its fallback `get()` value is built with `defaultUnitsFor(locale)` plus schema defaults (not persisted); `DraftRepository.put(formId, data)` stamps `updatedAt` from the clock.
- [x] 001-B6 — DB open sequence and first-run initial rows
  - Files: `src/db/open.ts`, `src/db/errors.ts`, `src/db/open.test.ts`
  - Do: implement spec open sequence (version-less read of on-disk version → snapshot if 0 < disk < code → open `HealthDb` → append `meta.migrationLog` → ensure `settings` (locale units, `reactionWindowMinutes:360`, `modules:{}`, `ai:{enabled:false, sendConstraints:false}`, `theme:'system'`, common fields) and `meta.deviceId` (UUID v4) + `dbCreatedAt` via add-if-absent in one tx); IndexedDB unavailable → typed `StorageUnavailableError`.
  - Tests: integration — first open creates the rows; second open changes neither (deep-equal incl. `updatedAt`); locale `en-US` vs `de-DE`; unavailable IDB surfaces the typed error.
  - Satisfies: AC10, AC26
  - Note: `openDatabase` takes the pre-migration step as a `beforeUpgrade(fromDbVersion)` hook, because `db/snapshot.ts` arrives in 001-B7; B7 makes the snapshot the default. A failed upgrade throws `DatabaseUpgradeError` (in `db/errors.ts`) for the recovery screen to catch. `meta.migrationLog` is appended only when an upgrade actually ran. The initial settings row also gets its `changes` row, written in the same transaction as the rest of the setup (every write is change-logged, G-AC5). Optional `createDb` / `dependencies` parameters allow the test-only version chain and IndexedDB stubs.
- [x] 001-B7 — Pre-migration snapshot, recovery and envelope builder
  - Files: `src/domain/transfer/build-envelope.ts`, `src/application/transfer/envelope-builder.ts`, `src/application/transfer/envelope-builder.test.ts`, `src/db/{snapshot.ts, recovery.ts, snapshot.test.ts, recovery.test.ts}`, `src/test/fixtures/db/{v0-test.json, v1-empty.json}`, `src/test/fixtures/export/v1-minimal.json`
  - Do: pure `buildEnvelope(userTables, meta)` (domain) includes only the 11 user tables; application wrapper reads repositories; `snapshot.write(reason)` opens version-less, writes `backups {id, createdAt, reason:'pre_migration', fromDbVersion, payload}` and prunes to newest 2; `recovery.ts` opens raw (no version) and returns an envelope for emergency export; test-only fake v0→v1 chain with a throwing upgrade stub.
  - Tests: integration — snapshot exists before upgrade; ≤ 2 backups kept after 3 runs; failed upgrade leaves v0 data readable via recovery; unit — envelope `tables` excludes `drafts, changes, meta, secrets, backups`; golden `v1-minimal.json` parses.
  - Satisfies: AC15 (data side), AC37
  - Note: the fake "v0" is Dexie version 0.5, since Dexie versions must be > 0. The test chain declares 0.5 → the real v1 with a stub upgrade function. `openDatabase` (B6 file) now gains a required `appVersion` and uses `writeSnapshot` as its default `beforeUpgrade`. `buildExportEnvelope` reads any objects with `all({includeDeleted:true})`, which matches the `Repository` interface. Application tests can't import the Dexie repositories, so it is tested with stub repositories. Fixture JSON files use the format `{fixture, dbVersion, stores, tables}`. `v1-empty.json` is checked against the permanent v1 `stores`, and the builder's output is checked against `v1-minimal.json`. Added `domain/transfer/build-envelope.test.ts` (domain unit-test rule).
- [x] 001-B8 — Version-change handling and reset
  - Files: `src/db/version-change.ts`, `src/db/version-change.test.ts`, `src/db/reset.ts`, `src/db/reset.test.ts`
  - Do: `db.on('versionchange')` closes the connection and sets an observable `staleTab` flag; `reset.ts` = `db.close()` → `Dexie.delete()` → clear `localStorage`/`sessionStorage` → delete non-precache Cache Storage entries (exposed for 007).
  - Tests: integration — two Dexie instances, newer version opened → older receives `versionchange` and closes; reset removes DB and storage keys (mocked caches).
  - Satisfies: AC16 (data side)
  - Note: `watchVersionChange(db)` returns a small observable `{isStale(), subscribe()}` and closes with `disableAutoOpen` so the old tab doesn't reopen. `resetAllData(db, env)` takes injectable `localStorage` / `sessionStorage` / `caches` (defaults: the browser globals) and keeps caches whose names start with `workbox-precache`. It is not wired to any UI (spec 007).

## Phase C — Application core
Goal: registry, flags, events, settings service, reconcile/lifecycle, drafts and storage-persist ready for 002+ ·
Exit criteria: `npm test` green incl. `application/**` and `app/lifecycle.test.ts`; AC25 (service), AC31 (infra), AC35,
AC36, AC38–AC41 checked.

- [x] 001-C1 — Typed event bus
  - Files: `src/application/events/{domain-events.ts, event-bus.ts, event-bus.test.ts}`
  - Do: `DomainEvent` union per ARCH §7; `on(type, h) → unsubscribe`, `emit(e)` synchronous fan-out with per-handler try/catch; errors go to `app/log` port shape `{event, ids}` (no payload).
  - Tests: unit — handlers receive events; throwing handler doesn't block others; unsubscribe works.
  - Satisfies: AC40
  - Note: `application/` may not import `app/`, so the bus takes an injected `Logger` (`{event, ids}` shape, default no-op); `app/log.ts` (001-D7) is passed in by the composition root. Async handler rejections are isolated too. `dietStage.changed.stageCode` is `string` until spec 003 adds `StageCode`.
- [x] 001-C2 — Feature flags, module registry and v1 module definitions
  - Files: `src/application/modules/{feature-flags.ts, module-registry.ts, types.ts, module-registry.test.ts}`, `src/app/modules.ts`
  - Do: typed flag accessor over `import.meta.env.VITE_FLAG_*` (`'1'` = on); `ModuleDefinition` incl. `routes, nav, addSheetTiles, moreRows, progressSegments, todayContributions, checkInSections, eventHandlers, dependsOn`; `isEnabled = flagOn && (required || settings.modules[id] ?? defaultEnabled(profile))`, unmet `dependsOn` → disabled; flagged-off modules contribute nothing; `subscribe` fires on `profile.updated`/`settings.updated`; register `core, diet, meals, reactions, daily-health` (required), `ostomy, bowel` (optional, placeholder defaults — finalised by 002), `exercise, goals, reports, ai-notes` (flags off).
  - Tests: unit — flag unset ⇒ disabled regardless of settings and no contributions; override true/false; absent ⇒ `defaultEnabled(profile)`; required always on; subscribe callback on events.
  - Satisfies: AC38, AC39
  - Note: contribution types are minimal and React-free (route screens are lazy loaders typed `unknown`); owner specs extend them. The registry gets settings overrides and the profile through an injected `loadState()`, reloaded on `profile.updated` / `settings.updated`. Handlers of modules whose release flag is on are wired once and run only while the module is enabled. Placeholder defaults: `ostomy` off, `bowel` on (spec 002 finalises); `exercise`/`goals`/`reports` default on per specs 008–010; `ai-notes` defaults off, and its `settings.ai.enabled` switch (ARCH §5) is left to spec 011. The v1-definitions test lives in `src/app/modules.test.ts`, because `application/` tests may not import `app/`.
- [x] 001-C3 — Composition root, SettingsService and test services
  - Files: `src/app/{services.ts, providers.tsx}`, `src/application/services/{settings-service.ts, settings-service.test.ts}`, `src/test/utils/{createTestServices.ts, renderWithServices.tsx}`, `src/test/factories/{index.ts, settings.ts}`, `src/test/generators/two-year-dataset.ts` (seeded PRNG stub), `src/test/perf/README.md`, `src/app/services.test.ts`
  - Do: `createAppServices({db, clock, ids, env})` → `AppServices`; `ServicesContext` + `useServices()`; `SettingsService.get/update(patch)` validate → `uow.run(['settings','changes'])` → emit `settings.updated` after commit; `createTestServices()` uses fake-indexeddb with a unique DB name + `FixedClock`; factories parse through Zod.
  - Tests: service — update writes one change row and emits after commit; forced abort emits nothing; unit — `createAppServices` wires all members (app-layer test).
  - Satisfies: AC25 (service), AC40, AC2 (application/app tests)
  - Note: `createAppServices` is async, because it reads `meta.deviceId` (needed for change rows) from the already-open DB. `env` = `{locale, appVersion, flags, log?}`. `AppServices` holds `clock, ids, env, uow, events, modules, repos {settings, meta, drafts}, services {settings}`. The registry's profile is `undefined` until spec 002 adds the profile repository. `SettingsService.update` applies a shallow patch. `renderWithServices` is first used by the phase D RTL suites; the two-year generator is a seeded-PRNG frame with no tables yet.
- [x] 001-C4 — Reconcile runner and lifecycle triggers
  - Files: `src/application/{reconcile.ts, reconcile.test.ts}`, `src/app/{lifecycle.ts, lifecycle.test.ts}`
  - Do: `register({id, moduleId, run(trigger)})`; `run(trigger)` executes jobs of enabled modules sequentially, debounced 500 ms per trigger; lifecycle emits `app.started` on boot, `day.rolledOver{localDate}` on `visibilitychange` → visible when `localDateOf(clock.now(), clock.tz())` differs from last seen date, `network.online` on `online`, each followed by one `reconcile.run(trigger)`.
  - Tests: unit with fake timers + `FixedClock` across midnight; online event; no jobs ⇒ resolves; disabled-module jobs skipped.
  - Satisfies: AC41
  - Note: only the AC41 triggers are wired (`app.started`, `day.rolledOver`, `network.online`); `app.resumed` is not (see Risks). Debounce is trailing, per trigger: callers in a burst share one promise. A failing job is logged (ids only) and the remaining jobs still run. `startLifecycle` takes injectable `doc` / `win` (defaults: `document` / `window`) and returns a stop function; it isn't started from `main.tsx` until the app shell is wired (phase D).
- [x] 001-C5 — `useDraft` hook
  - Files: `src/features/_shared/useDraft.ts`, `src/features/_shared/useDraft.test.tsx`, `src/features/_shared/index.ts`
  - Do: `useDraft(formId)` returns `{draft, updatedAt, save(data), discard()}`; field changes debounced 500 ms into `DraftRepository`; `discard()`/successful save delete the row; no age purge; ESLint zone allows any feature to import `src/features/_shared` (see Risks).
  - Tests: hook test with fake timers — row exists ≤ 600 ms after change; existing draft returned on mount with `updatedAt`; discard deletes.
  - Satisfies: AC35, AC36
  - Note: `save(data)` records field changes (debounced write) and `discard()` deletes the draft; forms call `discard()` after a successful entry save, which is how "on save … the row is deleted" (AC35) is met. A pending change is flushed when the form unmounts. `draft` / `updatedAt` are the values stored when the form opened. The `.eslintrc.cjs` per-feature zones now let every feature import `src/features/_shared`. Added the allowed boundary fixture `eslint-fixtures/feature-shared-import.ts`, which fails without the allowance. `features/_shared` still needs adding to ARCH §4 (001-E3).
- [x] 001-C6 — Storage-persist adapter
  - Files: `src/application/ports/storage-persist.ts`, `src/infra/storage-persist.ts`, `src/infra/storage-persist.test.ts`
  - Do: `request()` calls `navigator.storage.persist()` once if it exists and stores `meta.storagePersisted`; `persisted()` reads `navigator.storage.persisted()`; no-op when the API is missing.
  - Tests: unit with mocked `navigator.storage` — called once across two requests; result stored; missing API safe.
  - Satisfies: AC31 (infra part)
  - Note: `infra/` may not import repositories, so the adapter takes a `recordResult(persisted)` callback; the composition root will pass `meta.set('storagePersisted', …)` when it is wired (spec 002 / phase D). "Once" applies per adapter instance (the promise is cached). With the API missing, `request()` resolves false without storing anything and `persisted()` returns false.

## Phase D — App shell, UI kit & PWA
Goal: fixed 5-tab shell, guards, placeholder screens, Preferences, update/storage rows, CSP and recovery/stale-tab
screens · Exit criteria: `npm test` green incl. RTL suites; `npm run build` produces SW + manifest; AC15–AC33 UI parts
checked.

- [x] 001-D1 — Design tokens and core shared components
  - Files: `src/ui/{tokens.css, typography.css, BottomNav.tsx, AddButton.tsx, Sheet.tsx, EmptyState.tsx, ListRow.tsx, SegmentedControl.tsx, LiveRegion.tsx}` + `*.test.tsx`, `src/ui/icons/*.svg`
  - Do: CSS custom properties exactly per UX §3.1 (light + dark via `prefers-color-scheme` and `[data-theme]` override), rem type scale and system font stack (UX §3.2), reduced-motion fallbacks; `BottomNav` 64 px + safe-area, items ≥ 48×48, labels always shown, active = icon + label colour + 3 px indicator + `aria-current="page"`; `Sheet` focus trap, Esc/scrim/swipe-down/Close, returns focus to invoker.
  - Tests: RTL — nav order/labels/`aria-current`; Sheet focus in/out and close paths; SegmentedControl roles.
  - Satisfies: AC17, AC18 (sheet mechanics), AC27 (tokens), AC33 (system fonts)
  - Note: token values are exactly UX §3.1. Every text/background pair and the 3:1 boundary/focus pairs were checked and pass WCAG AA in both themes, so no lightness changes were needed. Added `src/ui/Icon.tsx` (bundled SVGs painted with `currentColor` through a CSS mask, so the active-tab colour applies) and `src/ui/ui.css` (component styles; the plan lists only `tokens.css` and `typography.css`). `BottomNav` / `ListRow` take a `renderLink` prop so the app can pass router links without `ui/` importing app code. Test setup: the Vitest `dom` project sets `globals: true` (React Testing Library cleans up automatically between tests), and `src/test/jest-dom.d.ts` adds the matcher types.
- [x] 001-D2 — Remaining shared form/feedback components
  - Files: `src/ui/{StickySaveBar.tsx, Snackbar.tsx, Disclosure.tsx, ScalePicker.tsx, DateTimeField.tsx}` + `*.test.tsx`
  - Do: presentational only, per UX §3.5 (`ScalePicker` radiogroup, two rows, Clear; `Snackbar` ≥ 10 s, pauses on focus, `role="status"`, one action; `Disclosure` `aria-expanded`); save-error banner copy component from UX §7.
  - Tests: RTL by role/label — ScalePicker selection/clear; Snackbar timer pause; Disclosure toggles.
  - Satisfies: — (spec UX notes; consumed by 002–006 ACs)
  - Note: the save-error banner is `src/ui/SaveErrorBanner.tsx`. Shared UI copy lives in `src/ui/strings.ts`, which copy lint checks. `ScalePicker` uses the UX §3.5 default anchor words (per-scale anchors via props). `DateTimeField` takes `now` and `timeZone` as props (`ui/` never reads the clock) and uses `@date-fns/tz` for the native picker. A `Snackbar` duration below 10 s is raised to 10 s. Extra RTL tests cover StickySaveBar, SaveErrorBanner and DateTimeField.
- [x] 001-D3 — Router, guards, focus/title and placeholder screens
  - Files: `src/app/{router.tsx, router.test.tsx, ErrorBoundary.tsx}`, `src/app/shell/{AppShell.tsx, FirstRunGuard.tsx, NavVisibility.tsx, useScreenTitle.ts, TodayScreen.tsx, JournalScreen.tsx, ProgressScreen.tsx, WelcomePlaceholder.tsx, StorageUnavailableScreen.tsx}`, `src/app/strings.ts`
  - Do: `createBrowserRouter` with shell routes from spec table + lazy enabled-module `routes`; `FirstRunGuard` (no profile or no `onboardingCompletedAt` → `/welcome` except `/welcome` and `/setup/*`); `*` → `/today` (or `/welcome`); `/progress` → `localStorage['ht.progressSegment']` or `/progress/stage`, segments from enabled `progressSegments`; route meta `fullScreen` hides nav for `/log/*`, `/setup/*`, `/welcome`; on route change focus `h1` and set `document.title = "HealthTracker — <static name>"`; Today/Journal/Progress EmptyStates with spec copy; top-level error boundary copy; IndexedDB-unavailable screen.
  - Tests: RTL `router.test.tsx` — redirects (unknown, first-run, progress default + last-used), segments only for enabled modules (Stage, Foods), nav hidden on full-screen routes, focus on h1 + title, empty states render without errors.
  - Satisfies: AC19, AC20, AC21, AC22, AC23, AC24 (Today/Journal/Progress)
  - Note: added per user decision 2026-10-24: startup wiring. `src/app/bootstrap.tsx` (called by `main.tsx`) opens the DB, builds the services with `createAppServices`, starts the lifecycle and renders the app. `StorageUnavailableError` shows the storage-unavailable screen; any other failure shows the calm error fallback until 001-D7 adds the recovery screen for `DatabaseUpgradeError`. Tests: `bootstrap.test.tsx`, plus an AC9 check in `test/e2e/smoke.spec.ts` (real browser: IndexedDB `healthtracker` v1, 16 stores).
  - Note: the first-run guard needs the profile, so the profile stub gained `onboardingCompletedAt?` (DATA_MODEL §3.1), and `AppServices` gained `repos.profile` (read-only use until spec 002) and `reconciler`. The registry now receives the profile. `diet` / `meals` contribute the Stage / Foods `progressSegments`. Route errors use the same calm fallback through the router's `errorElement`. `/more`, `/more/preferences` and `/more/about` show placeholder screens until 001-D5. The Stage empty state has no action button, because its target screen (change stage) belongs to spec 003. Extra files: `shell/ScreenHeading.tsx`, `shell/PlaceholderScreen.tsx`, `app.css`, `env.d.ts`. `vite.config.ts` defines `import.meta.env.APP_VERSION`. The spec-mandated "Your saved data is safe." sentence is on the copy-lint allowlist, with its reason.
- [x] 001-D4 — Bottom nav wiring and Quick-add sheet
  - Files: `src/app/shell/{BottomNavContainer.tsx, QuickAddSheet.tsx, QuickAddSheet.test.tsx, BottomNav.test.tsx}`
  - Do: five fixed items Today · Journal · Add · Progress · More; Add opens sheet without URL change, title "Add" focused, tiles from `registry.enabled()` `addSheetTiles` sorted by `order` (none yet), Repeat row slot empty; close returns focus to Add.
  - Tests: RTL — URL unchanged on Add; focus on title; Esc / scrim / Close return focus; tiles render from a stub module.
  - Satisfies: AC17, AC18
  - Note: `App` passes `BottomNavContainer` as the router's nav. Tabs are marked current by path prefix (e.g. `/journal/:date` → Journal). Tile labels resolve through `appStrings.quickAdd.tiles[labelKey]` (empty until features add tiles). Choosing a tile closes the sheet and calls `tile.open()`. The ≥ 48 px size checks are E2E (001-E2).
- [x] 001-D5 — More, Preferences and About
  - Files: `src/features/settings/{index.ts, strings.ts, components/MoreScreen.tsx, components/Preferences.tsx, components/About.tsx, hooks/useSettings.ts, hooks/useTheme.ts, Preferences.test.tsx, MoreScreen.test.tsx}`, `scripts/gen-licenses.mjs`
  - Do: `/more` rows from `moreRows` contributions (unbuilt features omitted) per UX §6.12; `/more/preferences` Weight kg/lb, Temperature °C/°F, Fluids ml/fl oz, Theme System/Light/Dark via `SettingsService.update`, plus empty slots for linking window (005) and day counters (002); theme applied as `data-theme` on `<html>`; `/more/about` version, disclaimer, privacy statement, generated `licenses.json`.
  - Tests: RTL — each toggle calls update once and UI reflects it immediately; no other table changes; theme System follows mocked `matchMedia` dark, Light/Dark override; More renders only contributed rows.
  - Satisfies: AC24 (More), AC25, AC26 (UI shows defaults), AC27
  - Note: `scripts/gen-licenses.mjs` exists as a no-op placeholder from 001-A1 (user decision); this task replaces it with the real generator.
  - Note: done — `scripts/gen-licenses.mjs` now writes `dist/licenses.json` (production dependencies: name, version, licence). `/more/about` fetches it from the same origin and says calmly when it is unavailable (it isn't precached, because it is written after the service worker is generated). The `core` module contributes the Preferences and About rows on `/more`, and `MoreRowContribution` gained an optional `metaKey`. The theme is applied as `data-theme="light" | "dark"` (System resolves through `matchMedia`, live; without `matchMedia` the CSS fallback applies), and `App` calls `useTheme()`. The D3 placeholder screen was removed. The About disclaimer sentence ("doesn't … recommend foods") is on the copy-lint allowlist, with its reason. Added `About.test.tsx`.
- [x] 001-D6 — PWA plugin, update row and storage note
  - Files: `vite.config.ts`, `public/icons/{icon-192.png, icon-512.png, maskable-192.png, maskable-512.png}`, `src/app/pwa/{register.ts, UpdateRow.tsx, UpdateRow.test.tsx, StorageNote.tsx, StorageNote.test.tsx}`
  - Do: `VitePWA({registerType:'prompt', injectRegister:null, workbox:{globPatterns, runtimeCaching:[], navigateFallback:'/index.html'}, manifest})` per spec; `registerSW({onNeedRefresh})` sets observable `updateAvailable`; `/more` shows "An update is ready. [Restart app]" (never auto-reloads, even on form routes) → `updateSW(true)`; passive storage note on `/more` when `persisted()` is false.
  - Tests: RTL with mocked `virtual:pwa-register` — row appears on need-refresh; no reload without tap; tap calls `updateSW(true)`; storage note toggles on `persisted()`.
  - Satisfies: AC28 (precache), AC29, AC30, AC31 (UI)
  - Note: `VitePWA` is configured exactly as the spec says, plus `includeManifestIcons: false` (the PNGs already match `globPatterns`). The generated `sw.js` precaches only build assets and registers only the navigation fallback route. Icons are simple generated PNGs (teal square, white plus; the maskable versions keep the mark inside the safe zone). `register.ts` exports one `pwaUpdates` store; `bootstrap` registers it, and `UpdateRow` / `StorageNote` render on `/more`. `AppServices` gained `storagePersist`, whose result is recorded into `meta.storagePersisted`. Vitest aliases `virtual:pwa-register` to a stub (`src/test/utils/pwa-register-stub.ts`). The UX §7 storage-note sentence ("…keep it safe") is on the copy-lint allowlist. The offline reload (AC28) and v1→v2 update flow are proven by E2E in 001-E2.
- [x] 001-D7 — CSP/headers, recovery and stale-tab screens, dev logger
  - Files: `index.html` (CSP meta), `public/_headers`, `src/app/shell/{RecoveryScreen.tsx, RecoveryScreen.test.tsx, StaleTabNotice.tsx, StaleTabNotice.test.tsx}`, `src/app/log.ts`, `src/app/log.test.ts`
  - Do: meta CSP = ARCH §13 minus `frame-ancestors`; `_headers` full CSP incl. `frame-ancestors 'none'` + `Referrer-Policy: no-referrer`; RecoveryScreen "Your data is safe. Export a copy." with **Export copy** (recovery envelope → download via Blob in `infra/` file-sink stub); StaleTabNotice "A newer version is open. Reload to continue." + Reload; `log.ts` accepts only `{event, ids}`.
  - Tests: RTL — recovery button produces a JSON blob from `recovery.ts`; stale notice shown when `staleTab` flips; unit — logger rejects payload keys.
  - Satisfies: AC15 (UI), AC16 (UI), AC32
  - Note: the CSP `<meta>` is in `index.html` and the built `dist/index.html` (no inline scripts or styles). A small `vite.config.ts` plugin strips the meta only on the dev server, because Vite dev injects inline styles and the React refresh preamble; checked: dev HTML has no CSP, built HTML has it, and E2E passes under it. `bootstrap` now shows `RecoveryScreen` on `DatabaseUpgradeError` (`readRecoveryEnvelope` → JSON `File` `healthtracker-backup-<date>.json` → download FileSink stub `infra/file-sink.ts`, completed in spec 007; failure copy from UX §6.12). It also watches `versionchange` and passes the stale-tab state to `App`, which overlays `StaleTabNotice`. `log.ts` is the only console use, behind a `{event, ids}` shape check, dev-only; it is the `env.log` default. The recovery sentence "Your data is safe. Export a copy." is on the copy-lint allowlist. Added tests: `bootstrap-recovery.test.tsx`, `infra/file-sink.test.ts`.
  - Note (phase D exit): ACs whose plan mapping includes phase E tasks (AC17, AC18, AC22, AC23, AC28–AC30, AC32, AC33) stay unticked until 001-E1/E2 verify them. Their RTL and build-side parts are in place.

## Phase E — Build checks, E2E & docs
Goal: artifact-level guarantees and end-to-end proof on a mobile viewport; docs current · Exit criteria: `npm run ci`
green locally and in GitHub Actions; all AC1–AC41 checked in spec; SCHEMA_HISTORY v1 entry merged.

- [x] 001-E1 — Build artifact checks
  - Files: `scripts/check-dist.mjs`, `scripts/check-sw.test.ts`, `scripts/check-csp.test.ts`, `scripts/check-bundle-urls.test.ts`, `package.json` (`build` runs check-dist)
  - Do: `dist/` has `index.html`, `manifest.webmanifest`, `sw.js`, hashed assets; SW precache list only JS/CSS/HTML/icons/manifest and no `registerRoute` beyond navigation fallback; meta CSP and `_headers` equal the ARCH §13 string; regex over `dist/**` finds no `http(s)://` except `https://api.anthropic.com` (none expected in v1) and no external font/script/style links.
  - Tests: build-level Vitest suites run after `npm run build` in CI.
  - Satisfies: AC1, AC29, AC32, AC33
  - Note: `build` now ends with `node scripts/check-dist.mjs`. The `dist/` suites (`check-sw`, `check-csp`, `check-bundle-urls`, with shared helpers in `scripts/build-output.ts`) skip when `dist/` is missing, so `npm test` can still run before a build in CI. CI runs them right after `build` with `REQUIRE_DIST=1`, which turns a missing `dist/` into a failure (new step in `ci.yml`). The expected CSP is read from ARCHITECTURE §13 itself. The bundle-URL check scans `.js/.css/.html/.webmanifest` and allows only `https://api.anthropic.com` plus a reviewed list of library string literals that are never requested: XML namespaces, and React / React Router / Dexie / Workbox error-message links (each with its reason). The E2E network guard shows none of them is ever requested.
- [x] 001-E2 — E2E: shell, offline, network guard, update
  - Files: `test/e2e/{shell.spec.ts, offline.spec.ts, network-guard.spec.ts, update.spec.ts}`
  - Do: shell — nav items bounding boxes ≥ 48 px, `aria-current`, focus on h1 + title per route, Add sheet open/close, nav hidden on `/welcome`; offline — preview build, load once, `context.setOffline(true)`, reload every shell route; network guard — a test page doing an external fetch fails the guard; update — serve build v1, then v2, assert row appears and no reload until tap.
  - Tests: E2E (Playwright, mobile-390 + mobile-360).
  - Satisfies: AC17, AC18, AC22, AC23, AC28, AC30, AC34
  - Note: run on Chromium `mobile-390` and `mobile-360`: 32 passed (two expected failures counted as passes), three times in a row with no retries. The WebKit projects (`webkit-mobile-390` / `-360`) are configured but could not run here (WebKit isn't installed in the build workspace); run them on the user's Mac. Onboarding is marked complete by writing a synthetic profile row to IndexedDB (`test/e2e/helpers.ts`) until spec 002 adds the UI. The network-guard test requests `https://api.anthropic.com`, because the CSP already blocks every other origin before a request is made; it is marked `test.fail()`, and a probe without that mark showed the guard's failure message. `update.spec.ts` serves a copy of `dist/` from its own server on port 4174, swaps in a "v2" `sw.js`, and checks that the row appears, the page stays in the same document, and only the tap reloads. The offline and update specs retry once (Risks).
- [x] 001-E3 — Documentation and status
  - Files: `docs/platform/SCHEMA_HISTORY.md` (new, v1 entry), `docs/platform/ARCHITECTURE.md` (note `_shared` + domain envelope builder if accepted), `docs/platform/DEVELOPMENT.md` (commands, flags, test harness), `docs/USER_GUIDE.md` (stub: install to home screen, Preferences, update row), `docs/ROADMAP.md`
  - Do: record Dexie v1 + `exportVersion` 1; document scripts, `.env` flags, `createTestServices`; update roadmap status.
  - Tests: — (docs)
  - Satisfies: AC2 (documented commands), Definition of Done item 5
  - Note: new `docs/platform/SCHEMA_HISTORY.md` (Dexie v1 / IndexedDB 10, `exportVersion` 1, fixtures, test-only migration chain) and `docs/platform/DEVELOPMENT.md` (scripts, flags, boundaries, test harness, E2E, startup). New `docs/USER_GUIDE.md` stub (install, Preferences, update row, recovery / stale-tab messages). ARCHITECTURE §4 / §4.1 now record `features/_shared` and `domain/transfer/build-envelope.ts` (plan defaults accepted by the user). ROADMAP 001 → In review.

## AC coverage
| AC | Task(s) |
|---|---|
| AC1 | 001-A1, 001-E1 |
| AC2 | 001-A1, 001-A4, 001-B1, 001-C3, 001-E3 (+ layer tests in B3–B8, C1–C4) |
| AC3 | 001-A1, 001-A2 |
| AC4 | 001-A5 |
| AC5 | 001-A2, 001-A3 |
| AC6 | 001-A2, 001-A3 |
| AC7 | 001-A2, 001-A3 |
| AC8 | 001-A2, 001-A3 |
| AC9 | 001-B3 |
| AC10 | 001-B1, 001-B6 |
| AC11 | 001-B2, 001-B4 |
| AC12 | 001-B4 |
| AC13 | 001-B4 |
| AC14 | 001-B5 |
| AC15 | 001-B7, 001-D7 |
| AC16 | 001-B8, 001-D7 |
| AC17 | 001-D1, 001-D4, 001-E2 |
| AC18 | 001-D1, 001-D4, 001-E2 |
| AC19 | 001-D3 |
| AC20 | 001-D3 |
| AC21 | 001-D3 |
| AC22 | 001-D3, 001-E2 |
| AC23 | 001-D3, 001-E2 |
| AC24 | 001-D3, 001-D5 |
| AC25 | 001-C3, 001-D5 |
| AC26 | 001-B1, 001-B6, 001-D5 |
| AC27 | 001-D1, 001-D5 |
| AC28 | 001-D6, 001-E2 |
| AC29 | 001-D6, 001-E1 |
| AC30 | 001-D6, 001-E2 |
| AC31 | 001-C6, 001-D6 |
| AC32 | 001-D7, 001-E1 |
| AC33 | 001-D1, 001-E1 |
| AC34 | 001-A4, 001-E2 |
| AC35 | 001-B5, 001-C5 |
| AC36 | 001-C5 |
| AC37 | 001-B7 |
| AC38 | 001-C2 |
| AC39 | 001-C2 |
| AC40 | 001-C1, 001-C3 |
| AC41 | 001-B2, 001-C4 |

## Risks & mitigations
| Risk | Mitigation |
|---|---|
| **High-risk area: `src/db`, base repository and export envelope** — mistakes here propagate to every feature and to user data. | Phase B lands first after tooling, with integration tests per invariant; golden fixtures committed and kept forever; `regression-impact-analyzer` mandatory before merge. |
| **Spec gap — envelope builder location vs boundaries:** spec puts the builder in `application/transfer` (test plan) but `db/snapshot.ts` must reuse it, and `src/db` may not import `src/application`. | Plan puts the pure `buildEnvelope` in `src/domain/transfer/` with a thin application wrapper; flag to architect to confirm/record in ARCH §4. |
| **Spec gap — `useDraft` location:** test plan uses `features/_shared/`, which is not in the coding-standards layout and would be blocked by the cross-feature zone. | Follow the spec path and add an explicit ESLint allowance for `src/features/_shared`; ask architect to add it to ARCH §4 (or relocate) — recorded in 001-E3. |
| **Spec gap — `app.resumed`:** ARCH §7/rulings add `app.resumed` (throttled 15 min) as a reconcile trigger; AC41 lists only `app.started`, `day.rolledOver`, `network.online`. | Plan implements the AC41 triggers only; raise with spec owner (009 needs `app.resumed`) rather than adding unspecified behaviour. |
| **Spec gap — storage note location:** AC31 says `/more`; UX §7 says More → Your data (screen owned by 007). | Implement on `/more` per AC31; 007 may move it. |
| Open questions OQ-001-3 (chart lib vs CSP), -5 (update row also on Today?), -6 (hosting), -7 (CI host). | None block 001; `_headers` + meta fallback is provider-neutral; GitHub Actions assumed. |
| WebKit E2E flakiness with service workers/offline. | CI runs Chromium mobile-390 (AC4); WebKit runs locally/nightly; offline spec retried once. |
| Dependency drift (vite-plugin-pwa / ESLint major versions; `.eslintrc.cjs` is legacy format in ESLint 9). | Pin versions in lockfile; if ESLint 9 is chosen use `ESLINT_USE_FLAT_CONFIG=false` or note deviation in PR. |
| Bundle-URL scan false positives from library comments/licence strings. | Scan only executable assets, maintain a reviewed allowlist in the test with comments. |

## Rollback / data safety
- No user data exists before 001 ships, but Dexie v1 is a **permanent contract**: the `stores` strings, table names and
  `exportVersion` 1 must not change after release without a version bump + migration (ADR-0011).
- The snapshot/recovery path (B7, D7) is proven with a test-only v0→v1 chain before any real migration exists; recovery
  never deletes or retries.
- Rollback of a bad 001 build = redeploy the previous static build; prompt-based SW updates mean users only move when they
  tap **Restart app**. `db/reset.ts` is exposed but not wired to any UI in 001.
- Golden fixtures `v1-empty.json` / `v1-minimal.json` are kept forever for later import/migration tests.

## Verification
- `npm ci && npm run lint && npm run lint:copy && npm run typecheck && npm test -- --coverage && npm run build && npm run test:e2e`
  (or `npm run ci`); GitHub Actions green on the PR.
- `npx vitest run scripts/` (boundary, config, CSP, SW, bundle-URL checks).
- Phone checks (installed PWA via `npm run preview` over HTTPS tunnel or LAN): install to home screen; five tabs with
  labels; Add sheet opens/closes one-handed; Preferences units/theme persist across restart; airplane mode → app reloads
  all routes; deploy a second build → "An update is ready" row on More, no auto reload; DevTools → IndexedDB
  `healthtracker` v1 with 16 tables; no network requests in DevTools Network panel.

## Done checklist
- [ ] Acceptance criteria AC1–AC41 in docs/specs/001-project-scaffold.md are met and checked off.
  - Note: 40 of 41 checked. AC4 stays open: the workflow file is in place and every step passes locally, but a real GitHub Actions run (including the intentional-failure dry run) needs a PR, and there is no GitHub access in the build workspace.
- [x] Tests per `testing.md` pass; `npm run lint && npm run typecheck && npm test` clean (plus `lint:copy`, build checks, E2E).
  - Note: verified on a clean clone 2026-10-24: lint, lint:copy, typecheck, `npm test -- --coverage` (298 passed; the `dist/` suites skip before a build), build + `REQUIRE_DIST=1` build checks (14 passed), E2E on Chromium `mobile-390` + `mobile-360` (32 passed). The WebKit projects run on the user's Mac (WebKit can't be installed here; user-approved).
- [ ] `code-reviewer` run with no open blocking findings.
  - Note: left for the review step (Status: In review).
- [ ] `regression-impact-analyzer` run (touches `db/`, `domain/`, shared `ui/`).
  - Note: left for the review step (Status: In review).
- [x] Docs updated (`docs/platform/SCHEMA_HISTORY.md`, `DEVELOPMENT.md`, ARCH notes; `docs/USER_GUIDE.md` stub for Preferences/install/update).
- [x] Roadmap status updated in `docs/ROADMAP.md`.
  - Note: 001 → In review; it moves to Done after the review step.
