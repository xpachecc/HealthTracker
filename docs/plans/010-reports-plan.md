# Plan — 010 Reports: food tolerance table and trends with stage markers
Spec: docs/specs/010-reports.md · Branch: feat/010-reports · Release: v3 · Estimate: 6 sessions · Status: Not started
Depends on: plan 009 (metric registry/catalog, `buildDailyAggregates`, shared `domain/correlation/exposures.ts`), plan 008 (`exercise.minutes`, `exercise` module); v1 plans 003 (`stageAt`, stage history), 004 (meals/foods, food detail `/progress/foods/:foodId`, tolerance chips), 005 (reactions `mealIds`), 006 (`dailyHealth`), 007 ("Export for your care team" target `/more/data`).

## Approach
Reports are read-only projections, so the work is almost entirely pure domain plus screens: no schema change, no migration, no new index. First extend the shared exposure engine (filters, preparation sets, stage at `eatenAt`, `minSeverity`) and build the tolerance table, Wilson baseline comparison, tier wording and sorting with exact-string unit tests and a banned-word lint. Then trend series built from the 009 metric catalog (daily gaps, weekly buckets beyond 183 days, unit conversion), stage markers/bands and the neutral summary. A `ReportService` loads ranged data through repositories behind a `ReportCompute` port so the same pure functions can move to a Web Worker if measurement requires it. Finally the lazy-loaded `reports` module UI (tolerance list/table, filters, food-detail breakdowns, accessible Recharts trends), then perf/bundle gates, E2E with axe, and docs.

## Progress
| Phase | Tasks | Done |
|---|---|---|
| A — Domain: exposures, tolerance table, wording | 4 | 0 |
| B — Domain: trend series, stage markers, summary | 3 | 0 |
| C — Report service, worker port, module and hooks | 3 | 0 |
| D — Reports UI | 5 | 0 |
| E — Perf, bundle, E2E, docs | 4 | 0 |

## Phase A — Domain: exposures, tolerance table, wording
Goal: the tolerance model (rows, breakdowns, baseline, tiers, wording, sort) is pure and exactly tested · Exit criteria: `exposures`, `tolerance-table`, `baseline`, `wording` tests green; banned-word lint passes; lint layer rules clean.
- [ ] 010-A1 — Exposure building with filters
  - Files: `src/domain/correlation/exposures.ts`, `src/domain/correlation/exposures.test.ts`
  - Do: `buildExposures(meals, foods, stageHistory, filters)`: one exposure per live meal per food with ≥ 1 eaten item (`percentEaten` absent or > 0); preparation set = preparations of that food's eaten items in the meal; stage = `stageAt(eatenAt)` or "No stage set"; filters: range on `localDate`, stage, preparation; `isFollowedBy(exposure, reactionsByMeal, minSeverity)` explicit `mealIds` link only, `notFoodRelated` never, `severity ≥ minSeverity`; per exposure `followed`, `maxSeverity`; meal→reactions map O(M+R).
  - Tests: unit — one per meal; percentEaten 0 excluded / absent = eaten; boiled+fried rice counts in both prep rows, once in total; stage at backdated `eatenAt`; deleted meals/reactions excluded (reaction linked to deleted meal not counted); unlinked-in-window, linked-elsewhere, not-food-related not counted; minSeverity.
  - Satisfies: AC1.6, AC2.1, AC4.2
- [ ] 010-A2 — Tolerance table, baseline and Wilson comparison
  - Files: `src/domain/correlation/tolerance-table.ts`, `src/domain/correlation/baseline.ts`, tests beside
  - Do: `buildToleranceTable(input)` → rows (`n`, `k`, `avgSeverity` 1 dp absent when k=0, `tier`, `comparison?`, `byPreparation`, `byStage` with n=0 rows omitted), baseline `{K, N}` over eligible meals under the same range/stage/preparation filters; foods with n=0 not listed; soft-deleted foods flagged hidden; group by `foodId`, current `Food.name`. `wilsonInterval(k,n,1.645)`, `compareToBaseline` only when n ≥ 5 and N ≥ 20.
  - Tests: unit — totals and avg severity; baseline under stage+prep filters; tier boundaries n = 0,1,2,3,4,5 and N = 19/20; Wilson labels more/similar/less with fixed fixtures; renamed and hidden foods.
  - Satisfies: AC1.3, AC1.4, AC1.5, AC1.6, AC2.1, AC2.2
- [ ] 010-A3 — Observation wording, caveat, banned-word lint
  - Files: `src/domain/correlation/wording.ts`, `src/features/reports/strings.ts`, `src/domain/correlation/wording.test.ts`
  - Do: tier → message key + params for the compact row line ("14 times · symptoms after 1 (7%) · avg strength 2/10", "2 times · symptoms after 1 · too few to see a pattern", "few data" tag) and the detail sentences per the Tiers table, baseline sentence, comparison labels, fixed caveat, "How this is counted" copy (linked symptoms only, minimum-severity filter, caveat); % rounded and always beside "k of n".
  - Tests: unit — exact strings per tier; caveat text; banned-word lint over `strings.ts` and all wording outputs (causes, caused, triggers, because, safe, unsafe, should, recommend, risk, improving, worsening, better, worse, good food, bad food).
  - Satisfies: AC1.2, AC1.3, AC1.4, AC1.5, AC1.9, AC2.3
- [ ] 010-A4 — Sorting, status filter, header model
  - Files: `src/domain/correlation/tolerance-sort.ts`, `src/domain/correlation/tolerance-sort.test.ts`
  - Do: sorts Most eaten (default) · Highest % (n ≥ 3 by % desc, ties n desc, n < 3 last) · A–Z · Status; status filter (All/Tolerated/Caution/Avoid for now/Not tried); header model "Showing <F> foods · <range label>".
  - Tests: unit — each sort incl. ties and n < 3 placement; status filter; header count.
  - Satisfies: AC1.1, AC1.7, AC4.2

## Phase B — Domain: trend series, stage markers, summary
Goal: trend data, stage overlays and summary text are pure and match the 009 catalog · Exit criteria: `series`, `stage-markers`, `summary` tests green.
- [ ] 010-B1 — Series builder with buckets and units
  - Files: `src/domain/trends/series.ts`, `src/domain/trends/series.test.ts`
  - Do: `buildSeries(metricId, aggregates, range, bucket)` from metric `computeDay` (`checkin.*`, `sleep.hours`, `body.weight` daily view, `fluids.ml`, `bowel.bmCount`, `ostomy.emptyings|volumeMl`, `exercise.minutes`); unknown → gap (no interpolation); ≤ 183 days daily; > 183 days weekly buckets starting `settings.firstDayOfWeek`, mean of days with a value, per-bucket n days; ≤ 365 points; display units (weight, fluid) via `domain/units/convert.ts`; `fluids.ml` partial flag → hollow marker + note.
  - Tests: unit — gaps; 183 vs 184 days; week start Sun/Mon; point cap for "All"; kg→lb, ml→fl oz; partial marker.
  - Satisfies: AC3.2, AC3.3, AC3.5, AC5.2
- [ ] 010-B2 — Stage markers and bands
  - Files: `src/domain/trends/stage-markers.ts`, `src/domain/trends/stage-markers.test.ts`
  - Do: one marker per `DietStageEntry.startedAt` in range (local date in entry `tz`) with glyph + short-name key; bands `[startedAt, endedAt ?? now]` clipped to range, alternating; stage open at range start → band from left edge labelled.
  - Tests: unit — entry before range; multiple changes; open entry; regression direction.
  - Satisfies: AC3.4
- [ ] 010-B3 — Summary text and empty-state rule
  - Files: `src/domain/trends/summary.ts`, `src/domain/trends/summary.test.ts`
  - Do: "<Metric> averaged <x> over this period (<n> check-ins). Last 7 days: <y> (<m> check-ins)." ("logged days" for non-check-in metrics), units, neutral words only; also the chart `aria-label`; `< 2` values → empty-state model with count.
  - Tests: unit — numbers/counts; check-ins vs logged days; banned-word check; empty threshold 1 vs 2.
  - Satisfies: AC3.7, AC3.8, AC3.9

## Phase C — Report service, worker port, module and hooks
Goal: features get live, filterable report models without touching Dexie · Exit criteria: service tests green on fake-indexeddb; module flag hides routes; filters never reach URL/title/storage.
- [ ] 010-C1 — `ReportService`
  - Files: `src/application/reports/report-builder.ts`, `src/application/reports/report-builder.test.ts`, `src/app/services.ts`
  - Do: `toleranceTable(filters)` and `trends(metricIds, range)` load ranged data via repositories (`meals` by `eatenAt`, `reactions` by `*mealIds` for meals in range, `dailyHealth`/`exerciseSessions` by `localDate`, `dietStageEntries`, `foods`, settings); call domain functions; return serializable `ReportModel`; never writes (no `Food.tolerance` change).
  - Tests: service — model equals domain output on a fixture; filters applied; no writes (change-log count unchanged).
  - Satisfies: AC1.1, AC1.6, AC2.4, AC3.1
- [ ] 010-C2 — `ReportCompute` port and Web Worker adapter
  - Files: `src/application/ports/report-compute.ts`, `src/infra/report-worker.ts`, `src/infra/report-worker.worker.ts`, tests beside
  - Do: port with inline implementation (default) and worker implementation running the same pure functions on serialized input; selection by a constant set from target-phone measurement (> 200 ms → worker); worker bundled `'self'` (CSP `worker-src 'self'`).
  - Tests: unit — inline and worker paths produce deep-equal results (worker via Vitest worker shim); input stays responsive (no main-thread compute when worker on).
  - Satisfies: AC5.1
- [ ] 010-C3 — `reports` module, hooks, session filter state
  - Files: `src/app/modules.ts`, `src/features/reports/index.ts`, `src/features/reports/hooks/{useToleranceReport,useTrends,useReportFilters}.ts`, tests beside
  - Do: module (`VITE_FLAG_REPORTS`, `defaultEnabled:()=>true`, `progressSegments` "Reports", lazy routes); hooks call `ReportService` inside `useLiveQuery`-driven refresh; filters held in an in-memory session store (restored on back navigation; never URL, `document.title`, or storage); trend chips filtered by `registry.isEnabled` for `bowel`/`ostomy`/`exercise`.
  - Tests: RTL/integration — flag/toggle hides segment + routes; filters restored after navigating back; URL/title/localStorage untouched; data change refreshes result; disabled-module chips hidden.
  - Satisfies: AC4.3, AC5.3, AC6.1, AC6.2

## Phase D — Reports UI
Goal: UX §6.15, F13, §6.11 v3 additions, §8 chart a11y implemented · Exit criteria: RTL tests green (role/label queries); no color carries meaning; `dataviz` skill loaded before chart code.
- [ ] 010-D1 — Reports index and tolerance screen with filters
  - Files: `src/features/reports/components/{ReportsIndexScreen,ToleranceScreen,ToleranceRow,ToleranceFilterSheet,HowCounted}.tsx`, tests beside
  - Do: `/progress/reports` (Food tolerance, Trends, Export for your care team → `/more/data`, observation note); `/progress/reports/tolerance` stacked rows (name, status chip icon+word, observation line), header, default Last 90 days + Most eaten; filter sheet: range chips + "Custom…" (two native pickers, from ≤ to ≤ today), Stage, Preparation, Minimum strength, Status; sort menu; "How this is counted ▾"; empty state with range chip action; row → food detail.
  - Tests: RTL — default header/range/sort; filters change rows; custom range validation; How-counted copy; empty state; status chips not editable here.
  - Satisfies: AC1.1, AC1.2, AC1.7, AC1.9, AC1.10, AC4.1, AC4.2
- [ ] 010-D2 — "View as table" for tolerance
  - Files: `src/features/reports/components/ToleranceTable.tsx`, test beside
  - Do: `<table>` with `<caption>`, headers Food · Status · Times eaten · Symptoms after · % · Avg strength, sticky first column, horizontal scroll container; toggle back restores stacked rows.
  - Tests: RTL — table semantics by role; columns; toggle round-trip.
  - Satisfies: AC1.8
- [ ] 010-D3 — Food detail breakdowns
  - Files: `src/features/reports/components/FoodBreakdowns.tsx` (exported via `src/features/reports/index.ts`), `src/features/foods/components/FoodDetailScreen.tsx` (render slot), tests beside
  - Do: "By preparation" and "By stage" tables (n, k, % per tier, avg severity); baseline sentence "Across all meals in this period: K of N (P%)" + comparison only when n ≥ 5 and N ≥ 20; caveat directly below any %; status chips remain user-set (no report write).
  - Tests: RTL — breakdown rows and tiers; baseline gating; caveat placement; tolerance unchanged after render.
  - Satisfies: AC1.3, AC2.1, AC2.2, AC2.3, AC2.4
- [ ] 010-D4 — Accessible trend chart wrapper
  - Files: `src/ui/charts/TrendChart.tsx`, `src/ui/charts/TrendChart.test.tsx`
  - Do: Recharts line (single hue `--primary`, gaps not connected, hollow partial markers); stage rules with glyph labels and alternating `--surface-2` bands; compare series dashed `--info-fg` with right axis + unit label when units differ; `role="img"` + `aria-label` = summary; tap a point shows its value (no hover-only); reduced-motion (no animation); presentational only (no data access).
  - Tests: RTL — role/label; compare dashed + right axis when units differ; tap shows value; bands/markers rendered.
  - Satisfies: AC3.4, AC3.6, AC3.8
- [ ] 010-D5 — Trends screen
  - Files: `src/features/reports/components/{TrendsScreen,TrendsTable,CompareMenu}.tsx`, tests beside
  - Do: `/progress/reports/trends` metric chips (Overall default, Pain, Energy, Mood, Appetite, Sleep (hours), Weight, Fluids, Bowel movements or Ostomy output with emptyings/volume sub-toggle, Active minutes) by module; range chips 2 wk · 1 mo (default) · 3 mo · 6 mo · 1 yr · All; Compare ▾; summary; "View as table" (date, value, unit, n for buckets, stage); empty state.
  - Tests: RTL — chips by module state; defaults; units per settings; table columns; empty copy with count.
  - Satisfies: AC3.1, AC3.5, AC3.7, AC3.8, AC3.9, AC6.2

## Phase E — Perf, bundle, E2E, docs
Goal: budgets proven and flows verified at phone size · Exit criteria: perf smoke ×3, bundle check, E2E with axe and network guard green; docs updated.
- [ ] 010-E1 — Performance smoke
  - Files: `src/test/perf/reports.perf.test.ts`
  - Do: reference dataset: full-history tolerance table < 500 ms; trends "All" < 300 ms with ≤ 365 points; filter change recompute < 300 ms (×3 in CI). Record a target-phone measurement to decide 010-C2 worker switch.
  - Tests: perf.
  - Satisfies: AC5.1, AC5.2, AC5.4
- [ ] 010-E2 — Bundle size gate
  - Files: `scripts/check-bundle-size.mjs`, `package.json` (script), CI config
  - Do: after `npm run build`, fail if the reports route chunk (incl. Recharts) > 150 kB gzip or initial JS ≥ 250 kB gzip.
  - Tests: CI build script.
  - Satisfies: AC5.3
- [ ] 010-E3 — Playwright reports flows
  - Files: `e2e/reports.spec.ts`
  - Do: 390×844: Progress → Reports → Food tolerance → Stage filter → View as table; Trends → 3 mo; axe checks on both screens; module off hides segment; offline run; route guard on non-app requests.
  - Tests: E2E.
  - Satisfies: AC1.1, AC1.8, AC3.1, AC4.2, AC6.1
- [ ] 010-E4 — Documentation
  - Files: `docs/platform/ARCHITECTURE.md`, `docs/USER_GUIDE.md`, `docs/ux/000-app-ui.md` (delta), `docs/ROADMAP.md`
  - Do: correlation/trends implementation notes (worker decision, bucket rule); user guide "Reading your reports" (observations, sample sizes, caveat); UX delta for How-counted copy; roadmap status.
  - Tests: n/a (doc review).
  - Satisfies: — (Definition of Done)

## AC coverage
| AC | Task(s) |
|---|---|
| AC1.1 | 010-A4, 010-C1, 010-D1, 010-E3 |
| AC1.2 | 010-A3, 010-D1 |
| AC1.3 | 010-A2, 010-A3, 010-D3 |
| AC1.4 | 010-A2, 010-A3 |
| AC1.5 | 010-A2, 010-A3 |
| AC1.6 | 010-A1, 010-A2, 010-C1 |
| AC1.7 | 010-A4, 010-D1 |
| AC1.8 | 010-D2, 010-E3 |
| AC1.9 | 010-A3, 010-D1 |
| AC1.10 | 010-D1 |
| AC2.1 | 010-A1, 010-A2, 010-D3 |
| AC2.2 | 010-A2, 010-D3 |
| AC2.3 | 010-A3, 010-D3 |
| AC2.4 | 010-C1, 010-D3 |
| AC3.1 | 010-C1, 010-D5, 010-E3 |
| AC3.2 | 010-B1 |
| AC3.3 | 010-B1 |
| AC3.4 | 010-B2, 010-D4 |
| AC3.5 | 010-B1, 010-D5 |
| AC3.6 | 010-D4 |
| AC3.7 | 010-B3, 010-D5 |
| AC3.8 | 010-B3, 010-D4, 010-D5 |
| AC3.9 | 010-B3, 010-D5 |
| AC4.1 | 010-D1 |
| AC4.2 | 010-A1, 010-A4, 010-D1, 010-E3 |
| AC4.3 | 010-C3 |
| AC5.1 | 010-C2, 010-E1 |
| AC5.2 | 010-B1, 010-E1 |
| AC5.3 | 010-C3, 010-E2 |
| AC5.4 | 010-E1 |
| AC6.1 | 010-C3, 010-E3 |
| AC6.2 | 010-C3, 010-D5 |

## Risks & mitigations
- **Spec gap — preparation filter count:** AC4.2 says "Preparation (All or one of 8)" but the `Preparation` enum has 9 codes (as_is, raw, boiled, steamed, baked, fried, grilled, pureed, other). Plan lists all enum codes; confirm whether one is excluded.
- **Spec gap — two wording forms:** AC1.3/1.4 show a compact row line, while the Tiers table defines full sentences. Plan treats the compact line as the row text and the sentences as detail text, both from `wording.ts`; confirm with UX owner.
- **Spec gap — roadmap dependency:** ROADMAP lists 010 depending on 004–006, but the spec reuses the 009 metric catalog/aggregates and 008 exercise minutes. Plan depends on 009 and 008; ROADMAP to be corrected (010-E4).
- **Spec gap — UX range chips:** UX §6.15 shows 2 wk/1 mo/3 mo/All; spec AC3.1 adds 6 mo and 1 yr. Spec wins.
- **Proposed-only items:** OQ-3 (no 0-exposure foods), OQ-4 (weekly > 183 days), OQ-5 (no sleep-quality/Bristol chips) implemented as proposed.
- **Over-interpretation of correlations (safety):** tiers, counts always beside %, caveat, banned-word lint, no color semantics.
- **Bundle budget:** Recharts may push the chunk near 150 kB gz; gate in CI (010-E2); fall back to lightweight SVG (allowed by CLAUDE.md) if exceeded.
- **Performance on device:** perf smoke covers complexity; worker path ready behind the port if target-phone measurement > 200 ms.

## Rollback / data safety
- Read-only feature: no writes, no schema/index/migration, no export change. Reverting the branch or `VITE_FLAG_REPORTS=false` removes it with zero data impact.
- Food tolerance stays user-set only (asserted in tests).
- Changes to shared `domain/correlation/exposures.ts` affect v1 food evidence and 009 reintroduction goals: run `regression-impact-analyzer`; their tests must stay green.

## Verification
- `npm run lint && npm run typecheck && npm test`
- `npm run build` + bundle size check; `npm run test:e2e` (axe, offline, network guard)
- On a phone (installed PWA) with a seeded synthetic dataset: open Food tolerance, change stage/prep/min-strength/status filters, sort by Highest %, View as table (scroll, sticky column); open a food's breakdowns; Trends: each chip, 3 mo / 1 yr / All, Compare, View as table, tap points; VoiceOver/TalkBack reads summaries; dark mode contrast; airplane mode.

## Done checklist
- [ ] All spec 010 acceptance criteria met and checked off in the spec
- [ ] Tests per `testing.md` pass (domain unit incl. wording lint, service, RTL, E2E with axe and offline, perf smoke, bundle check); `npm run lint` and `npm run typecheck` clean
- [ ] `code-reviewer` run with no open blocking findings
- [ ] `regression-impact-analyzer` run (touches `domain/correlation`, shared `ui/charts`)
- [ ] Docs updated (USER_GUIDE reports; ARCHITECTURE notes)
- [ ] Roadmap status updated
