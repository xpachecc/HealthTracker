# Performance smoke tests

Vitest suites in this folder (`*.test.ts`) run domain analytics (goal evaluation, correlation, trends) on the
two-year synthetic dataset from `src/test/generators/two-year-dataset.ts` and assert the budgets in
`docs/platform/ARCHITECTURE.md` §14 with a ×3 tolerance in CI. They check complexity regressions, not micro-timings.

- Build the dataset once per suite with a fixed seed (`generateTwoYearDataset({ seed })`).
- Time only the pure domain function under test (`performance.now()` around the call).
- Synthetic data only — never real entries.

Suites are added by the feature specs that own each budget (004, 005, 009, 010).
