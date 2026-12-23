# Testing Rules

- **Domain logic** (`src/domain/`): unit tests required, including edge cases (empty data, timezone/DST boundaries,
  midnight meals, unit conversion, small sample sizes).
- **Repositories**: integration tests against `fake-indexeddb` (indexes, soft delete/restore, change-log rows,
  singleton/one-per-day invariants).
- **Application services**: tests with fake-indexeddb, a fixed `Clock`, and stub ports; assert events fire only
  after commit.
- **Migrations & import/export**: round-trip tests for every schema/export version, using fixtures in
  `src/test/fixtures/db/` and golden exports in `src/test/fixtures/export/` (kept forever).
- **Privacy**: the AI request body contains only allowlisted `StageCheckInput` keys; no request without module on,
  key, and consent. E2E fails on any request to an origin other than the app (Anthropic mocked only in its own test).
- **Performance smoke**: domain analytics (goal evaluation, correlation, trends) on the two-year synthetic dataset
  (`src/test/generators/`) within the budgets in ARCHITECTURE §14 (×3 in CI).
- **Boundaries**: ESLint layer rules must pass (part of `npm run lint`).
- Factories build entities by parsing through the real Zod schemas.
- **Components**: RTL tests for form validation and key interactions; query by role/label (keeps a11y honest).
- **E2E (Playwright, mobile viewport ~390×844)**: log a meal, log a reaction, complete daily check-in,
  log exercise, see a goal flip to "met", export data. Run offline mode at least once.
- Bug fixes start with a failing test.
- Fixtures are synthetic and live in `src/test/fixtures/`.
- Every change in behavior comes with a test that would fail without it. Never weaken, skip, or delete a test to pass.
- If a test fails, find out whether your change caused it before editing anything.
- If something can't be tested automatically, write down the manual steps and the result.
- `bash scripts/check.sh full` must pass before a change is "done". Run `bash scripts/check.sh all`, which adds the
  browser tests, when a screen changes and before review. Never report a test as passed unless you saw it pass.
