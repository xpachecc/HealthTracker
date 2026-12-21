# 001 — Project scaffold (Vite PWA, Dexie v1, registry, events, app shell)
Status: Draft   ·   Milestone: v1   ·   Updated: 2026-10-24

> Inherits all cross-cutting requirements and global ACs of [000](000-application-overview.md).
> Sources: [ARCHITECTURE](../platform/ARCHITECTURE.md) §2–5, §7, §11–16; [DATA_MODEL](../platform/DATA_MODEL.md) §1–4;
> ADR-0001, 0002, 0003, 0008, 0010, 0011, 0012, 0013; [UX](../ux/000-app-ui.md) §3, §4, §7, §8;
> [`coding-standards.md`](../../.claude/rules/coding-standards.md), [`testing.md`](../../.claude/rules/testing.md).

## Problem
Every later feature (002–011) needs the same foundation: an installable offline PWA, a versioned local database with
all tables, the layered folder structure with enforced boundaries, a module registry, an event bus, the fixed
five-tab app shell, a safe update flow, a locked-down CSP, and a test/CI harness. Building these ad hoc per feature would
violate ADR-0002 boundaries and the "never lose data" rule. This spec delivers that foundation with no user-facing
health features.

## Goals / Non-goals
**Goals**
- G1 Repository runs `npm run dev | build | preview | test | test:e2e | lint | typecheck` (+ `lint:copy`, `ci`).
- G2 Folder layout exactly per coding-standards / ARCH §4; ESLint boundary zones block layer violations.
- G3 Dexie `HealthDb` v1 with all 16 tables and indexes from DATA_MODEL §4; base repository stamping metadata and change
  log; `settings` singleton and `meta.deviceId` initialized on first open; snapshot + recovery paths.
- G4 Module registry with release flags and runtime enablement; event bus; reconcile skeleton.
- G5 App shell: 5-slot bottom nav (Today · Journal · Add · Progress · More), Quick-add sheet shell, Progress segmented
  shell, route table with lazy routes, first-run guard, `/more`, `/more/preferences` (units, theme), `/more/about`.
- G6 PWA manifest, precache-only service worker, prompt-based update flow, `storage.persist()` hook, CSP + headers.
- G7 Test harness (`createTestServices`, `renderWithServices`, factories, fixtures, two-year generator stub, network
  guard) and CI workflow.
- G8 Draft autosave infrastructure (`drafts` table + `useDraft` hook) used by every later form.

**Non-goals**
- Any feature screen content beyond placeholders/empty states (profile 002, stages 003, meals 004 …).
- Seed food catalog (004), export/import UI (007; the snapshot writer here reuses the envelope builder only).
- AI client and secret store implementation (011) — only the port interfaces exist.
- Choosing a hosting provider (headers file is provider-neutral `_headers` + meta fallback).

## User stories & acceptance criteria

### S1 — As a developer, I want a working toolchain, so that every feature is built and verified the same way
- [x] AC1: Given a clean checkout, When `npm ci && npm run build` runs, Then it exits 0 and `dist/` contains
  `index.html`, `manifest.webmanifest`, `sw.js`, and hashed assets.
- [x] AC2: Given a clean checkout, When `npm run lint && npm run typecheck && npm test` runs, Then all exit 0 and
  Vitest reports ≥ 1 test in each of `domain/`, `repositories/`, `application/`, `db/`, `app/`.
- [x] AC3: Given `tsconfig.json`, When inspected, Then `strict: true`, `noUncheckedIndexedAccess: true`,
  `noImplicitOverride: true` are set, and ESLint has `@typescript-eslint/no-explicit-any: error` and
  `no-console: error`.
- [ ] AC4: Given a pull request, When CI runs `.github/workflows/ci.yml`, Then jobs run `npm ci`, `lint`, `lint:copy`,
  `typecheck`, `test -- --coverage`, `build`, and `test:e2e` (Chromium, mobile viewport) and the workflow fails if any
  step fails.

### S2 — As a maintainer, I want layer boundaries enforced, so that domain logic stays pure and Dexie stays contained
- [x] AC5: Given a file in `src/domain/` that imports `dexie`, `react`, or anything from `src/{db,repositories,application,infra,features,app,ui}`,
  When `npm run lint` runs, Then it fails with an `import/no-restricted-paths` (or `no-restricted-imports`) error.
- [x] AC6: Given a file in `src/domain/` that references `Date.now`, `new Date()` with no args, `window`, or `fetch`,
  When lint runs, Then it fails (`no-restricted-globals` / `no-restricted-syntax`).
- [x] AC7: Given `src/features/a/x.ts` importing `src/features/b/components/Y`, When lint runs, Then it fails; importing
  `src/features/b` (its `index.ts`) passes.
- [x] AC8: Given any file outside `src/db/` and `src/repositories/dexie/` importing `dexie`, When lint runs, Then it fails;
  `src/application/` importing `src/db/`, `src/infra/` or `src/features/` fails; `src/ui/` importing
  `src/{repositories,application,db,infra}` fails.
  (AC5–AC8 are verified by lint fixture files under `eslint-fixtures/` that must fail, run by `scripts/lint-boundaries.test.ts`.)

### S3 — As the patient, I want my data stored safely on the phone from the first launch
- [x] AC9: Given an empty browser profile, When the app first opens, Then IndexedDB database `healthtracker` exists at
  Dexie version 1 with exactly the 16 tables and index specs listed in §Data (compared by `db.tables.map(t => t.schema)`).
- [x] AC10: Given first open, When the DB is ready, Then `settings` contains one row `{id:'settings', units:<locale defaults>,
  reactionWindowMinutes:360, modules:{}, ai:{enabled:false, sendConstraints:false}, theme:'system', …common fields}`
  and `meta` has `deviceId` (UUID v4) and `dbCreatedAt`; opening a second time changes neither.
- [x] AC11: Given any repository `put`, When it commits, Then the row has `createdAt` (insert only), `updatedAt =
  clock.now()`, `tz`, `schemaVersion`, and exactly one `changes` row `{entity, entityId, op:'put', at, deviceId}`;
  `softDelete` sets `deletedAt` and writes `op:'delete'`; `restore` clears it and writes `op:'restore'`.
- [x] AC12: Given a transaction that throws after `put`, When it aborts, Then neither the entity nor its `changes` row exists.
- [x] AC13: Given a row with `deletedAt`, When `get`, `all`, or any query method runs without `includeDeleted`, Then the
  row is excluded; with `includeDeleted: true` it is returned.
- [x] AC14: Given a singleton repository (`settings`), When `put` is called with any id other than `"settings"`, Then it
  rejects with a validation error and nothing is written.
- [x] AC15: Given a DB on disk at version N−1 (test-only fake v0→v1 chain using a fixture), When the app opens it with
  code version N, Then a `backups` row `{reason:'pre_migration', fromDbVersion:N−1, payload: ExportEnvelope}` exists before
  the upgrade, at most 2 backups are kept, and if the upgrade throws the old DB is still readable via `db/recovery.ts` and the
  recovery screen shows "Your data is safe. Export a copy." with a working **Export copy** button.
- [x] AC16: Given two tabs and a version change, When the newer tab opens the DB, Then the older tab receives
  `versionchange`, closes its connection, and shows "A newer version is open. Reload to continue." with a Reload button.

### S4 — As the patient, I want a simple, fixed navigation, so that I always know where things are
- [x] AC17: Given setup is complete, When any top-level screen renders, Then a bottom nav with exactly five items in
  order **Today · Journal · Add · Progress · More** is visible, labels always shown, each item ≥ 48×48 px (64 px tall
  bar + safe-area inset), active tab marked by icon + label color + 3 px top indicator and `aria-current="page"`.
- [x] AC18: Given the nav, When the user taps **Add**, Then the URL does not change and the Quick-add sheet opens with
  title "Add" focused, tiles rendered from `registry.enabled()` add-sheet contributions (none required in 001 beyond the
  container), and Esc / scrim tap / swipe-down / **Close** closes it, returning focus to Add.
- [x] AC19: Given the route table, When the app navigates to `/progress`, Then it redirects to the last-used segment, or
  `/progress/stage` by default; the segmented control shows only segments whose modules are enabled (v1: Stage, Foods).
- [x] AC20: Given any unknown path, When navigated to, Then the app redirects to `/today` (or the first-run route if setup
  is incomplete).
- [x] AC21: Given no `profile` row or `profile.onboardingCompletedAt` absent, When any route other than `/welcome` and
  `/setup/*` is requested, Then the app redirects to `/welcome` (spec 002 supplies the screens and resume logic).
- [x] AC22: Given a full-screen form route (`/log/*`, `/setup/*`, `/welcome`), When it renders, Then the bottom nav is hidden.
- [x] AC23: Given any route change, When the new screen mounts, Then focus moves to its `h1` and `document.title` is
  `HealthTracker — <static screen name>` (no entry content).
- [x] AC24: Given `/today`, `/journal`, `/progress/stage`, `/progress/foods` before their feature specs land, When rendered,
  Then each shows an `EmptyState` (UX §7) and no errors; `/more` lists rows per UX §6.12 rendered from registry/setting
  contributions (rows for unbuilt features omitted).

### S5 — As the patient, I want my display preferences remembered
- [x] AC25: Given `/more/preferences`, When the user selects Weight kg/lb, Temperature °C/°F, Fluids ml/fl oz, Theme
  System/Light/Dark, Then `settings` updates via `SettingsService.update` (one change row) and the UI reflects it
  immediately; changing units never modifies stored entries.
- [x] AC26: Given a device locale of `en-US`, When settings are first created, Then units default to `{weight:'lb',
  temperature:'f', fluid:'fl_oz', distance:'mi'}`; for any other locale `{kg, c, ml, km}`.
- [x] AC27: Given Theme = System, When `prefers-color-scheme` is dark, Then dark tokens (UX §3.1) apply; Light/Dark
  override the system setting.

### S6 — As the patient, I want the app to work offline and update only when I choose
- [x] AC28: Given the production build served once online, When the browser goes offline and the app is reloaded,
  Then the shell and all routes load from the precache.
- [x] AC29: Given the generated service worker, When its precache manifest and runtime routes are inspected, Then it
  precaches only build assets (JS/CSS/HTML/icons/manifest) and registers **no** runtime caching routes.
- [x] AC30: Given a new service worker is waiting, When the app detects it, Then a non-modal row "An update is ready.
  [Restart app]" appears on `/more` (UX §7); no automatic reload occurs; tapping **Restart app** calls
  `updateSW(true)` and reloads. If a form route is open, the row's button is still offered but the app never reloads
  without the tap.
- [x] AC31: Given onboarding completes (spec 002 calls `storagePersist.request()`), When `navigator.storage.persist`
  exists, Then it is called once and the result is stored in `meta.storagePersisted`; `/more` shows the passive
  storage note from UX §7 when `persisted()` is false.

### S7 — As the patient, I want strict network and content security
- [x] AC32: Given `dist/index.html`, When parsed, Then it contains a `<meta http-equiv="Content-Security-Policy">` equal to
  ARCH §13 minus `frame-ancestors` (ignored in meta), and `public/_headers` contains the full CSP including
  `frame-ancestors 'none'` plus `Referrer-Policy: no-referrer`.
- [x] AC33: Given the built bundle, When scanned, Then no `http(s)://` URL other than `https://api.anthropic.com` (v3 only)
  appears in JS/CSS/HTML, no external font/script/style links exist, and fonts use the system stack (UX §3.2).
- [x] AC34: Given the E2E suite, When any page requests an origin other than the app origin, Then the test fails
  (`test/e2e/fixtures.ts` route guard, used by every spec).

### S8 — As the patient, I want half-entered forms kept
- [x] AC35: Given a form using `useDraft(formId)`, When a field changes, Then within 600 ms (500 ms debounce) a `drafts`
  row `{key: formId, formId, data, updatedAt}` exists; on save or explicit discard the row is deleted.
- [x] AC36: Given a draft exists, When the form opens, Then `useDraft` returns `{draft, updatedAt}` so the form can offer
  "Continue your … from <time>?" [Continue] [Start new]; drafts are never auto-purged by age (OQ-001-2).
- [x] AC37: Given `drafts`, `changes`, `meta`, `secrets`, `backups`, When the export envelope builder runs, Then none of
  them appear in `tables` (they are not user tables).

### S9 — As a feature developer, I want registry, events and reconcile ready to plug into
- [x] AC38: Given a `ModuleDefinition` with `releaseFlag:'VITE_FLAG_EXERCISE'` and the env var unset, When the registry
  is built, Then `isEnabled('exercise')` is false regardless of settings, and its routes, nav, sheet tiles and handlers are
  not registered.
- [x] AC39: Given an optional module, When `settings.modules[id]` is `true|false`, Then `isEnabled` returns it; when absent,
  Then it returns `defaultEnabled(profile)`; required modules always return true; `subscribe` callbacks fire when
  `profile` or `settings` change.
- [x] AC40: Given a service that writes then emits, When the transaction commits, Then handlers receive the event after
  commit; if the transaction aborts, Then no event is emitted; a handler that throws does not prevent other handlers or
  break the save (error logged without payload).
- [x] AC41: Given the app starts, becomes visible on a new local date, or goes online, When those occur, Then
  `app.started`, `day.rolledOver{localDate}`, `network.online` are emitted and `reconcile.run(trigger)` is invoked once per
  trigger (debounced 500 ms); with no registered jobs it resolves without error.

## Data
### Dexie schema v1 (`src/db/versions/v1.ts`) — exactly DATA_MODEL §4
```ts
export const DB_NAME = 'healthtracker';          // parameterized later (ARCH §17)
export const version = 1;
export const stores = {
  profile:          'id, updatedAt',
  settings:         'id',
  dietStageEntries: 'id, startedAt, updatedAt',
  foods:            'id, nameKey, tolerance, lastUsedAt, seedKey, updatedAt',
  meals:            'id, eatenAt, localDate, *foodIds, updatedAt',
  reactions:        'id, observedAt, localDate, *mealIds, updatedAt',
  customSymptoms:   'id, nameKey, updatedAt',
  dailyHealth:      'id, localDate, updatedAt',
  exerciseSessions: 'id, startedAt, localDate, updatedAt',
  goals:            'id, status, updatedAt',
  alerts:           'id, createdAt, status, kind, refinementStatus, [relatedType+relatedId], updatedAt',
  changes:          '++seq, [entity+entityId], at',
  meta:             'key',
  drafts:           'key, updatedAt',
  secrets:          'key',
  backups:          'id, createdAt',
} as const;
// v1 has no upgrade function (initial create). aiNoteCache arrives in Dexie v2 with the v3 release (ARCH §11.1).
```

### Zod schemas created in 001 (`src/domain/schemas/`)
- `common.ts`: `Uuid`, `Instant`, `LocalDate` (regex + calendar validity), `IanaTz`, `Score10`, `Code`, text-limit helpers,
  `BaseEntitySchema` (DATA_MODEL §1.2).
- `settings.ts`: `SettingsSchema` per DATA_MODEL §3.2 **plus** `theme: 'system'|'light'|'dark'` (default `'system'`)
  — proposed addition (OQ-001-1); `dayCounters` is added by spec 002.
- Entity schemas for all other tables are stubs re-exported from one file per entity, finalized by their owner specs
  (002 profile, 003 dietStageEntry, 004 food/meal/alert, 005 reaction/customSymptom, 006 dailyHealth, 008, 009).
- `export-envelope.ts`: `ExportEnvelopeV1` (ARCH §11.4) — needed by the pre-migration snapshot.
- Reference enums in `src/domain/reference/units.ts` (DATA_MODEL §1.3).

### Infrastructure rows
| Table | Keys written by 001 |
|---|---|
| `meta` | `deviceId` (UUID, once), `dbCreatedAt` (Instant, once), `storagePersisted` (boolean), `migrationLog` (array of `{from,to,at,ok}`) |
| `drafts` | `{key, formId, data, updatedAt}` via `DraftRepository` (not change-logged, not exported) |
| `backups` | written by `db/snapshot.ts`; keep newest 2 |

### Export/migration impact
- Creates Dexie v1 and `exportVersion` 1; adds golden fixtures `src/test/fixtures/db/v1-empty.json` and
  `src/test/fixtures/export/v1-minimal.json` (settings only). `SCHEMA_HISTORY.md` gets the v1 entry.
- `settings.theme` is a non-indexed addition → no Dexie bump; included in exported `settings`. Import of an envelope
  without `theme` defaults it to `'system'` (handled in schema `.default`).
- No migrations in this spec beyond the test-only harness that proves the snapshot/recovery path (AC15).

## Behavior & rules
- **DB open sequence** (`db/open.ts`): (1) open version-less to read on-disk version; (2) if on-disk < code version and
  > 0 → `snapshot.write('pre_migration')`; (3) open `HealthDb` (Dexie runs upgrades in one tx); (4) on success append
  `meta.migrationLog`; on failure render `RecoveryScreen` (no retries, no deletes); (5) ensure `settings` + `meta`
  initial rows in one tx (idempotent `add`-if-absent).
- **Base repository** (`repositories/dexie/base-repository.ts`) is the only writer: validates with the entity Zod schema,
  stamps `createdAt` (insert)/`updatedAt`/`tz`/`schemaVersion`, writes the row and the `changes` row in the caller's
  transaction (`UnitOfWork.run`), never hard-deletes. `bulkUpsert(…, {preserveTimestamps})` for import.
- **Singletons**: `SingletonRepository<T>` with fixed id; `get()` returns `undefined` until created (profile) or the
  default (settings).
- **Clock/ids ports**: `Clock { now(): Date; tz(): string }`, `IdGenerator { uuid(): string }`; browser impl in
  `infra/`; `FixedClock` in `test/utils`. `domain/dates/local-date.ts` exports `localDateOf(instant, tz)` using `Intl`.
- **Module registry** (`application/modules/module-registry.ts`): `isEnabled(id) = flagOn(def) && (def.required ||
  (settings.modules[id] ?? def.defaultEnabled(profile)))`; `dependsOn` unmet → disabled. v1 definitions registered in
  `app/modules.ts`: `core, diet, meals, reactions, daily-health` (required) and `ostomy, bowel` (optional; defaults set by
  spec 002); `exercise, goals, reports, ai-notes` registered with release flags off.
- **Feature flags** (`application/modules/feature-flags.ts`): reads `import.meta.env.VITE_FLAG_EXERCISE|GOALS|REPORTS|AI_NOTES`
  (`'1'` = on); typed accessor; defaults off in `.env`, on in `.env.test` for flagged-module tests only when requested.
- **Event bus** (`application/events/event-bus.ts`): `on(type, handler) → unsubscribe`, `emit(event)`; synchronous
  fan-out with per-handler try/catch; `DomainEvent` union per ARCH §7. Services call `uow.run(...).then(() => bus.emit(...))`.
- **Reconcile** (`application/reconcile.ts`): `register(job: {id, moduleId, run(trigger)})`, `run(trigger)` executes jobs of
  enabled modules sequentially; triggers from `app/lifecycle.ts` (`visibilitychange` + date check against last seen
  `LocalDate`, `online` event, startup).
- **Router** (`app/router.tsx`): React Router v6 `createBrowserRouter`; routes = shell routes (below) + `routes`
  contributions from enabled modules; all feature routes lazy (`React.lazy`). Guards: `FirstRunGuard` (AC21),
  `NavVisibility` by route meta `{fullScreen: true}`.
  | Route | 001 content |
  |---|---|
  | `/today` | `TodayScreen` shell with header slot (date; counters from 002), card slots, timeline slot, EmptyState "Nothing logged yet today. Tap + when you're ready." |
  | `/journal`, `/journal/:date` | shell + EmptyState "Your entries will appear here, grouped by day." |
  | `/progress` | redirect (AC19) ; `/progress/:segment` shell with `SegmentedControl` |
  | `/more` | menu rows from contributions (UX §6.12) |
  | `/more/preferences` | Units + Theme (AC25–27); slots for linking window (005) and day counters (002) |
  | `/more/about` | version (`import.meta.env.APP_VERSION`), disclaimer text from UX §6.12, licenses (generated `licenses.json`), privacy statement |
  | `/welcome` | placeholder until 002 |
  | `*` | redirect (AC20) |
- **Last-used Progress segment** is stored in `localStorage` key `ht.progressSegment` (UI preference, not health data).
- **Quick-add sheet** (`app/shell/QuickAddSheet.tsx` using `ui/Sheet`): renders `addSheetTiles` contributions sorted by
  `order`; Repeat row slot (004).
- **Update flow** (`app/pwa/register.ts`): `registerSW({ onNeedRefresh })` from `virtual:pwa-register`; sets an
  observable `updateAvailable`; `/more` renders the row (AC30).
- **Drafts**: `useDraft(formId)` debounced 500 ms writes through `DraftRepository`; one draft per `formId`;
  no age-based purge (OQ-001-2).
- **Error boundary**: top-level boundary shows "Something went wrong. Your saved data is safe. [Reload]" — no stack
  traces or entry data rendered.
- **Edge cases**: IndexedDB unavailable (private mode quirks) → full-screen message "This browser can't store data for the
  app. Try opening it from your home screen or another browser." (no fallback storage); quota error on write → service
  rejects with `StorageFullError`, forms keep draft (UX §7 save-error copy).

## UX notes
- Nav, sheet, tokens, typography, touch targets: UX §3.1–3.5, §4.1 (D-1). Design tokens implemented as CSS custom
  properties in `src/ui/tokens.css` exactly as UX §3.1; `rem`-based type scale UX §3.2.
- Shared components scaffolded in `src/ui/` (presentational, no data access): `BottomNav`, `AddButton`, `Sheet`,
  `StickySaveBar`, `Snackbar`, `SegmentedControl`, `EmptyState`, `ListRow`, `Disclosure`, `ScalePicker`,
  `DateTimeField` (others added by owner specs). `ScalePicker` semantics per UX §3.5 (radiogroup, two rows, Clear).
- Global states UX §7: skeleton only if > 300 ms; save-error banner copy; update row; storage note.
- Accessibility UX §8: focus management, `aria-live` region provider (`ui/LiveRegion`), reduced motion.

## Safety & privacy
- CSP/headers per ARCH §13 / ADR-0012; no third-party runtime code; system fonts; icons bundled as SVG.
- `no-console` lint; dev logger (`app/log.ts`) accepts only `{event, ids}` shapes.
- Router never puts search text or entry content in URLs/history state (UX §4.2); title helper takes a static key.
- `drafts`, `secrets`, `changes`, `meta`, `backups` never exported (AC37); SW caches contain no data (AC29).
- "Delete all my data" (spec 007) will rely on `db.delete()` + SW cache purge + `localStorage.clear()` — 001 exposes
  `db/reset.ts` implementing that sequence.
- Reference: [`health-data-privacy.md`](../../.claude/rules/health-data-privacy.md).

## Technical Design
Summarizes the architect's design; see linked sections for rationale.
- **Folder layout**: coding-standards "Project layout" and ARCH §4 verbatim. Feature folders created now (empty
  `index.ts` + `strings.ts`): `onboarding, profile, diet-stages, meals, foods, reactions, daily-health, ostomy, exercise,
  goals, reports, alerts, ai-notes, settings, data-transfer`.
- **Boundaries** (ARCH §3.1, §4.1): `.eslintrc.cjs` `import/no-restricted-paths` zones:
  | target | from (forbidden) |
  |---|---|
  | `src/domain` | `src/{db,repositories,application,infra,features,app,ui}` + packages other than `zod`, `date-fns`, `@date-fns/tz` (via `no-restricted-imports` patterns) |
  | `src/db` | `src/{repositories,application,infra,features,app,ui}` |
  | `src/repositories` | `src/{application,infra,features,app,ui}` |
  | `src/application` | `src/{db,infra,features,app,ui}`, `src/repositories/dexie` |
  | `src/infra` | `src/{repositories,db,features,app,ui}` |
  | `src/features/<x>` | `src/{db,infra,repositories/dexie}`, `src/features/<y>/**` except `src/features/<y>/index.ts` |
  | `src/ui` | `src/{repositories,application,db,infra,features,app}` |
  Plus `dexie` import allowed only in `src/db/**`, `src/repositories/dexie/**`; `no-restricted-globals` (`fetch`,
  `window`, `localStorage`) and `no-restricted-syntax` (`Date.now()`, `new Date()` with zero args) in `src/domain/**`.
- **Composition root**: `app/services.ts` → `createAppServices({db, clock, ids, env})` returns `AppServices` (ARCH §3.2);
  `app/providers.tsx` exposes `ServicesContext`, `useServices()`; tests call `createTestServices()` with fake-indexeddb.
- **Interfaces** (illustrative):
  ```ts
  // application/ports/clock.ts
  export interface Clock { now(): Date; tz(): string }
  // repositories/types.ts — Repository<T>, SingletonRepository<T>, UnitOfWork (ARCH §11.2)
  export interface SingletonRepository<T extends BaseEntity> { get(): Promise<T | undefined>; put(e: T): Promise<T> }
  // application/modules/module-registry.ts — ModuleDefinition, ModuleRegistry (ARCH §5) + addSheetTiles?, moreRows?, progressSegments?
  export interface AddSheetTile { id: string; order: number; labelKey: string; icon: string; open(): void }
  // application/events/event-bus.ts
  export interface EventBus<E extends { type: string }> { on<T extends E['type']>(t: T, h: (e: Extract<E,{type:T}>) => void | Promise<void>): () => void; emit(e: E): void }
  ```
  `ModuleDefinition` gains three UI contribution arrays (`addSheetTiles`, `moreRows`, `progressSegments`) alongside
  `routes`/`nav`/`checkInSections` — a refinement of ARCH §5 so Add sheet, More menu and Progress segments render from
  the registry (UX G5). Flagged for ARCH update (OQ-001-4).
- **Storage**: ARCH §11.1–11.3, ADR-0001/0003/0011; files `db/database.ts` (`class HealthDb extends Dexie`, name param),
  `db/versions/v1.ts`, `db/open.ts`, `db/snapshot.ts`, `db/recovery.ts`, `db/reset.ts`.
- **Services in 001**: `SettingsService` (`get`, `update(patch)` — validate → tx → emit `settings.updated`).
- **PWA**: ARCH §13, ADR-0011. `vite.config.ts`: `VitePWA({ registerType:'prompt', injectRegister:null, workbox:{
  globPatterns:['**/*.{js,css,html,svg,png,webmanifest}'], runtimeCaching:[], navigateFallback:'/index.html' },
  manifest:{ name:'HealthTracker', short_name:'HealthTracker', display:'standalone', orientation:'portrait',
  theme_color/background_color per tokens, icons incl. maskable 192/512 } })`.
- **CSP**: `index.html` meta + `public/_headers` (ARCH §13 string). Inline styles: React's `style` prop uses CSSOM and is
  not blocked by `style-src 'self'`; no `<style>` injection libraries allowed (OQ-001-3 for chart libs in v3).
- **Dependencies** (runtime): `react@18`, `react-dom@18`, `react-router-dom@6`, `dexie@4`, `dexie-react-hooks`,
  `zod@3`, `date-fns@4`, `@date-fns/tz`. Dev: `vite`, `@vitejs/plugin-react`, `vite-plugin-pwa`, `typescript@5`,
  `vitest`, `@vitest/coverage-v8`, `jsdom`, `fake-indexeddb`, `@testing-library/react`, `@testing-library/user-event`,
  `@testing-library/jest-dom`, `@playwright/test`, `@axe-core/playwright`, `eslint`, `typescript-eslint`,
  `eslint-plugin-import`, `eslint-plugin-react-hooks`, `eslint-plugin-jsx-a11y`, `prettier`, `license-checker-rseidelsohn`
  (licenses.json at build). Exact versions pinned in `package-lock.json`.
- **npm scripts**:
  | Script | Command |
  |---|---|
  | `dev` | `vite` |
  | `build` | `tsc -b && vite build && node scripts/gen-licenses.mjs` |
  | `preview` | `vite preview --port 4173` |
  | `test` | `vitest run` |
  | `test:watch` | `vitest` |
  | `test:e2e` | `playwright test` (webServer = `npm run preview`) |
  | `lint` | `eslint . --max-warnings 0 && vitest run scripts/lint-boundaries.test.ts` |
  | `lint:copy` | `node scripts/lint-copy.mjs` (banned words, 000 G-AC14) |
  | `typecheck` | `tsc -b --noEmit` |
  | `format` | `prettier --write .` |
  | `ci` | `npm run lint && npm run lint:copy && npm run typecheck && npm test && npm run build && npm run test:e2e` |
- **Test harness** (ARCH §16, testing.md): `vitest.config.ts` (jsdom env for `features/`/`ui/`, node env elsewhere;
  `setupFiles: ['fake-indexeddb/auto', '@testing-library/jest-dom/vitest']`); `src/test/utils/{createTestServices.ts,
  renderWithServices.tsx, FixedClock.ts}`; `src/test/factories/` (parse through Zod); `src/test/fixtures/{db,export}/`;
  `src/test/generators/two-year-dataset.ts` (seeded PRNG; stub that features extend); `src/test/perf/` runner;
  `playwright.config.ts` projects `mobile-390` (390×844) and `mobile-360` (360×740), Chromium + WebKit; `test/e2e/fixtures.ts`
  with the network guard and axe helper.

## Test plan
| AC | Level | Test |
|---|---|---|
| AC1 | CI | `build` job asserts files exist (`scripts/check-dist.mjs`) |
| AC2, AC3 | CI/unit | CI steps; `scripts/check-config.test.ts` reads tsconfig/eslint config |
| AC4 | CI | workflow file review + intentional-failure dry run documented in PR |
| AC5–AC8 | Lint | `scripts/lint-boundaries.test.ts` runs ESLint API on `eslint-fixtures/{domain-imports-dexie.ts, domain-date-now.ts, feature-cross-import.ts, application-imports-db.ts, ui-imports-repo.ts}` expecting errors, and on allowed fixtures expecting none |
| AC9 | Integration | `db/database.test.ts` — open on fake-indexeddb, compare table names + `schema.indexes` to `stores` |
| AC10 | Integration | `db/open.test.ts` — first open creates settings/meta; second open idempotent; locale `en-US` vs `de-DE` (AC26) |
| AC11–AC13 | Integration | `repositories/dexie/base-repository.test.ts` with `FixedClock` |
| AC14 | Integration | `repositories/dexie/singleton-repository.test.ts` |
| AC15 | Integration | `db/snapshot.test.ts` (fixture v0 test schema → v1; failing upgrade stub; backups ≤ 2); `db/recovery.test.ts`; RTL `RecoveryScreen.test.tsx` |
| AC16 | Integration + RTL | `db/version-change.test.ts` (two Dexie instances), `StaleTabNotice.test.tsx` |
| AC17, AC18, AC22, AC23 | RTL + E2E | `app/shell/BottomNav.test.tsx`, `QuickAddSheet.test.tsx` (focus, Esc, scrim), `e2e/shell.spec.ts` (bounding boxes ≥ 48 px, `aria-current`, title, focus on h1) |
| AC19, AC20, AC21, AC24 | RTL | `app/router.test.tsx` (redirects, segment visibility from registry, first-run guard, empty states) |
| AC25–AC27 | Service + RTL | `application/services/settings-service.test.ts`; `features/settings/Preferences.test.tsx`; theme via `matchMedia` mock |
| AC28 | E2E | `e2e/offline.spec.ts` (preview build, `context.setOffline(true)`, reload) |
| AC29 | Build | `scripts/check-sw.test.ts` — inspect `dist/sw.js` precache list; assert no `registerRoute` beyond navigation fallback |
| AC30 | RTL + E2E | `app/pwa/UpdateRow.test.tsx` (mock `virtual:pwa-register`), `e2e/update.spec.ts` (serve build v1 then v2) |
| AC31 | Unit | `infra/storage-persist.test.ts` (mock `navigator.storage`) |
| AC32 | Build | `scripts/check-csp.test.ts` |
| AC33 | Build | `scripts/check-bundle-urls.test.ts` (regex over `dist/**`) |
| AC34 | E2E | `e2e/network-guard.spec.ts` (deliberate external fetch in a test page fails the guard) |
| AC35, AC36 | Hook + integration | `features/_shared/useDraft.test.tsx` (fake timers), `repositories/dexie/draft-repository.test.ts` |
| AC37 | Unit | `application/transfer/envelope-builder.test.ts` |
| AC38, AC39 | Unit | `application/modules/module-registry.test.ts` (flag off, override, default, required, subscribe) |
| AC40 | Service | `application/events/event-bus.test.ts`; `settings-service.test.ts` asserts emit after commit and none on abort |
| AC41 | Unit | `app/lifecycle.test.ts` (visibilitychange with FixedClock across midnight, online event), `application/reconcile.test.ts` |

## Open questions
| # | Question | Owner | Resolution |
|---|---|---|---|
| OQ-001-1 | Add `settings.theme` (`system|light|dark`) — UX §6.12 needs it, DATA_MODEL §3.2 lacks it. | Architect | **Done:** DATA_MODEL §3.2. |
| OQ-001-2 | DATA_MODEL §3.13 says drafts purged after 7 days; UX Q-UX-7 + ux rule "never lose a half-entered form" say no silent expiry. | Architect | **Architect ruling:** accepted (ARCH §11.1). |
| OQ-001-3 | v3 chart library must not inject `<style>` elements under `style-src 'self'`; verify Recharts or use plain SVG. | spec 010 | Open |
| OQ-001-4 | `ModuleDefinition` UI contributions `addSheetTiles`, `moreRows`, `progressSegments` are not in ARCH §5. | Architect | **Done:** added to ARCH §5 (+ `todayContributions`). |
| OQ-001-5 | Update prompt location: ADR-0011 "banner" vs UX §7 "row on More". | UX | Spec uses UX row on More (non-modal); confirm whether Today should also show it |
| OQ-001-6 | Hosting provider (affects `_headers` format). | User | Open; `_headers` (Netlify/Cloudflare Pages syntax) + meta fallback |
| OQ-001-7 | CI host — GitHub Actions assumed. | User | Open |
