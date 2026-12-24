# Development
Updated: 2026-10-24 (spec 001)

## Setup
- Node.js ≥ 22.12 and npm 10+ (Vitest 5, jsdom 27 and Vite 8 require Node 22). `npm ci` installs the exact versions
  pinned in `package-lock.json`.
- E2E needs Playwright browsers matching `@playwright/test` 1.63.0: `npx playwright install chromium webkit`.

## Scripts
| Script | What it does |
|---|---|
| `npm run dev` | Vite dev server (the CSP `<meta>` is stripped in dev only — Vite injects inline styles) |
| `npm run build` | `tsc -b` → `vite build` (+ service worker, manifest) → `scripts/gen-licenses.mjs` (`dist/licenses.json`) → `scripts/check-dist.mjs` (AC1) |
| `npm run preview` | Serves `dist/` on port 4173 (used by E2E) |
| `npm test` / `npm run test:watch` | Vitest: `dom` project (jsdom) for `src/features`, `src/ui`, `src/app/**/*.test.tsx`; `node` project for everything else incl. `scripts/` |
| `npm run test:e2e` | Playwright (`webServer` = `npm run preview`; run `npm run build` first) |
| `npm run lint` | ESLint (`.eslintrc.cjs`, ESLint 8) + `scripts/lint-boundaries.test.ts` (layer boundary fixtures) |
| `npm run lint:copy` | Banned insight words in `src/**/strings.ts`, `domain/alerts/messages.ts`, `domain/correlation/wording.ts`; reviewed exceptions in `scripts/lint-copy.allowlist.json` (each with a reason) |
| `npm run typecheck` | `tsc -b --noEmit` (single project `tsconfig.json`; `tsconfig.node.json` is editor-only) |
| `npm run format` | Prettier |
| `npm run ci` | lint → lint:copy → typecheck → test → build → test:e2e |

Build-artifact suites (`scripts/check-sw.test.ts`, `check-csp.test.ts`, `check-bundle-urls.test.ts`) skip when
`dist/` is missing; run them after a build with `REQUIRE_DIST=1 npx vitest run scripts/check-` (CI does).

## One command for the checks
`scripts/check.sh` runs the scripts above. Claude's commit hook uses `quick`.

| Command | Runs |
|---|---|
| `bash scripts/check.sh quick` | lint, lint:copy, typecheck |
| `bash scripts/check.sh full` | quick, then tests, build, and the build-artifact suites |
| `bash scripts/check.sh all` | full, then browser tests on `mobile-390` |

## Where it runs
**Cloudflare (new home, plan 014, not published yet):** the Worker `daily-health` serves `dist/`. Its settings and code are in `cloudflare/app/`.
- `npm run build && npm run preview:cloudflare` runs it on this Mac. `E2E_HOST=cloudflare npm run test:e2e -- --project=mobile-390`
  runs the browser tests on it.
- It is published only as part of `/release`, from the owner's Mac, with `bash scripts/publish.sh publish`. Never run
  `wrangler deploy` by itself: it sends whatever is in `dist/`. `publish.sh check` does everything except publishing.
- Order: checks pass on the pull request, publish that commit to Cloudflare, check it live, then merge. Merging updates the old
  address, which then points to the new one.
- To go back: `npx wrangler rollback --config cloudflare/app/wrangler.jsonc`, then revert on `main`. Reverting `main` alone
  changes only the old address.
- A missing file must answer 404. `cloudflare/app/worker.ts` says why.
- `wrangler` stays at a version that supports Node 22.14. Later ones need 22.19.

**Old address:** GitHub Pages at https://xpachecc.github.io/HealthTracker/, built with `MOVED_TO`, which shows how to move. `.github/workflows/deploy-pages.yml` publishes every push to
`main` after `npm test`. `.github/workflows/ci.yml` runs all checks, but only on pull requests. Each release is recorded
in [`RELEASES.md`](RELEASES.md).

## Styles and icons
Styling uses Tailwind 4 with the look of shadcn preset `bMBtakqna` (ADR-0015). No shadcn or component package is
installed.

| File | Holds |
|---|---|
| `src/ui/tokens.css` | Colors for light and dark. `tokens.test.ts` checks their contrast |
| `src/ui/typography.css` | Page defaults: font, focus ring, reduced motion |
| `src/ui/theme.css` | The single style entry. Turns the tokens into Tailwind names |
| `src/ui/controls.css` | Shared controls, such as buttons, chips, cards, and sheets (`c-` classes) |
| `src/ui/classes.ts` | Functions and names that components use for those controls |

- To add an icon, add it to the list in `scripts/gen-icons.mjs` and run that script. The icons are stored in the
  project, so nothing is downloaded when the app runs.
- Size limits for styles and scripts are in `scripts/check-size.test.ts`.
- `src/ui/class-names.test.ts` fails if a class name from the old styles comes back.
- `test/e2e/layout.spec.ts` checks every screen at 360 px wide, at 100% and 200% text.
- Tests find elements by role or text first, then by `data-slot`, not by class name.

## Release flags
`.env` sets `VITE_FLAG_EXERCISE`, `VITE_FLAG_GOALS`, `VITE_FLAG_REPORTS`, `VITE_FLAG_AI_NOTES` to `0`; `'1'` turns a
module's code on at build time (`src/application/modules/feature-flags.ts`). `.env.test` keeps them off; a test that
needs a flagged module passes `flags` to `createTestServices({ flags: ['VITE_FLAG_EXERCISE'] })` (or uses
`vi.stubEnv`). Runtime enablement then follows `settings.modules[id] ?? defaultEnabled(profile)` (ARCH §5).

## Layer boundaries
Enforced by ESLint zones generated in `.eslintrc.cjs` (ARCH §3.1/§4.1): `domain/` imports only `zod`, `date-fns`,
`@date-fns/tz` (tests may also import `vitest`) and must not read the clock or browser globals; only `src/db/**` and
`src/repositories/dexie/**` import Dexie; features import each other only via `index.ts`, plus the shared hooks in
`src/features/_shared`. `scripts/lint-boundaries.test.ts` lints `eslint-fixtures/*.ts` at virtual paths in a
temporary mirror of `src/` and expects exact errors (or none for allowed cases).

## Test harness (`src/test/`)
| Helper | Use |
|---|---|
| `utils/createTestServices()` | Real `AppServices` over fake-indexeddb (unique DB per call), `FixedClock`, flags off; `dispose()` deletes the DB |
| `utils/renderWithServices(ui, services)` | RTL render inside `ServicesProvider` |
| `utils/FixedClock` | `now()`/`tz()` with `advance(ms)`, `set()`, `setTz()` |
| `factories/` | Builders that parse through the real Zod schemas (`buildSettings`) |
| `fixtures/db/`, `fixtures/export/` | Golden DB / export files — keep forever |
| `generators/two-year-dataset.ts` | Seeded PRNG (`createRng`) and the ARCH §14 dataset frame; features add table generators |
| `perf/` | Perf smoke suites (see its README) |
| `utils/pwa-register-stub.ts` | Vitest alias for `virtual:pwa-register` |

Setup files: `fake-indexeddb/auto`, `@testing-library/jest-dom/vitest`; the `dom` project uses `globals: true` so
React Testing Library cleans up automatically.

## E2E (`test/e2e/`)
- Every spec imports `test` from `fixtures.ts`: an automatic route guard fails the test on any request to another
  origin (AC34), plus `expectNoSeriousA11yViolations(page)` (axe, serious/critical).
- Projects: `mobile-390` (390×844) and `mobile-360` (360×740) on Chromium; `webkit-mobile-390` / `webkit-mobile-360`
  on WebKit. CI runs `--project=mobile-390`.
- `helpers.ts` seeds a completed onboarding profile until spec 002 adds the setup UI.
- `update.spec.ts` runs its own static server on port 4174 to swap builds.

## Startup
`src/app/main.tsx` → `bootstrap()` (`src/app/bootstrap.tsx`): open the DB (`db/open.ts`, pre-migration snapshot on
upgrade) → `createAppServices` → `startLifecycle` (app.started / day.rolledOver / network.online → reconcile) →
register the service worker (prompt mode) → render. `StorageUnavailableError` → storage message;
`DatabaseUpgradeError` → recovery screen with Export copy; other failures → calm error fallback.
