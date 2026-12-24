# HealthTracker — Architecture
Updated: 2026-10-24 (rev 2: rulings on spec 000–011 conflicts, see §19; owner `agent-architect`; spec 001 notes in §4) · Status: Approved baseline for specs 001–011

> This is the target architecture. Until code exists it is the design contract; once code exists, the code wins and
> this doc is updated to match (see `platform-docs` skill). Entity details live in [`DATA_MODEL.md`](DATA_MODEL.md).
> Decisions with lasting consequences are recorded as ADRs in [`docs/adr/`](../adr/).

## 1. Context and constraints

| Constraint | Source | Architectural consequence |
|---|---|---|
| Single user, one phone, no backend | D5, privacy rules | Static PWA; all state in IndexedDB; no server code |
| Never lose data | CLAUDE.md | Atomic writes, tested migrations, pre-migration snapshot, round-trip export/import |
| Works fully offline | CLAUDE.md | Precached app shell; every feature works offline except the optional AI refinement |
| One permitted network call (v3) | D2, privacy rules | AI behind a provider interface with a typed payload allowlist; CSP pins `connect-src` |
| Journal, not medical device | privacy rules | Observation wording lives in domain message catalogs; red flags are static, never AI |
| Meal log < 30 s | CLAUDE.md | Food catalog with recents/favorites; save path does no network and < 100 ms of work |
| Modules vary per patient | D6 | Module registry; profile-derived defaults + user toggles |
| ~2 years of data | architect role | Indexed `localDate`, embedded meal items, pure analytics that can move to a Web Worker |

## 2. Stack

| Concern | Choice | Notes |
|---|---|---|
| UI | React 18, TypeScript `strict`, Vite | Function components + hooks |
| Routing | React Router (data-less, lazy routes) | Reports/charts route lazy-loaded |
| PWA | `vite-plugin-pwa` (Workbox), `registerType: 'prompt'` | See §13 |
| Storage | Dexie 4 over IndexedDB, `dexie-react-hooks` (`useLiveQuery`) | See §11, ADR-0001 |
| Validation | Zod (entity schemas = single source of truth) | Types via `z.infer` |
| Dates | `date-fns` v4 + `@date-fns/tz`, `Intl` for local-date derivation | See §12, ADR-0008 |
| Charts | Recharts, lazy-loaded with reports (v3) | Or plain SVG for sparklines |
| IDs | `crypto.randomUUID()` | Secure context is guaranteed (HTTPS PWA) |
| AI (v3) | Direct `fetch` to Anthropic Messages API (no SDK) | Keeps bundle small; see §10, ADR-0005/0012 |
| Testing | Vitest, RTL, `fake-indexeddb`, Playwright (390×844) | See §16 |
| Lint | ESLint (+ `import/no-restricted-paths` for layer boundaries), Prettier | See §4.3 |

No global state library: persistent state is Dexie (read via `useLiveQuery`); ephemeral UI state is React state.
Cross-cutting singletons (services, registry, settings) are provided by one React context from the composition root.

## 3. Layered architecture

```mermaid
flowchart TD
  subgraph Presentation
    UI["ui/ — shared presentational components (no data access)"]
    F["features/* — screens, forms, hooks (vertical slices)"]
  end
  APP["app/ — composition root: providers, router, module registry assembly, PWA registration"]
  subgraph Application
    S["application/ — use-case services, event bus, alert pipeline, goal runner, report builder, import/export"]
  end
  D["domain/ — PURE: Zod schemas, reference content, dates, units, metrics, goal evaluator, correlation, alert rules, merge"]
  R["repositories/ — interfaces + Dexie implementations, change-log stamping"]
  DB["db/ — Dexie class, schema versions, migrations, open/recovery, snapshots"]
  INF["infra/ — browser adapters: AI client, secret store, file save/share, storage.persist"]

  APP --> F
  APP --> S
  APP --> INF
  F --> UI
  F --> S
  F -->|"read-only queries inside useLiveQuery"| R
  S --> D
  S --> R
  S -->|"via ports (interfaces)"| INF
  R --> D
  R --> DB
  DB --> D
  F --> D
```

### 3.1 Layer responsibilities and rules

| Layer | May import | Must not | Contains |
|---|---|---|---|
| `domain/` | `zod`, `date-fns` only | React, Dexie, `fetch`, `window`, `Date.now()` (clock is a parameter) | Schemas, reference data, pure functions |
| `db/` | `domain/`, `dexie` | React, application | Dexie schema versions, upgrade functions, snapshot/recovery |
| `repositories/` | `domain/`, `db/` | React, application, infra | Typed CRUD + queries; stamps `updatedAt`; appends change log |
| `application/` | `domain/`, `repositories/` (interfaces), own `ports/` | React, `db/` directly, `infra/` directly | Use cases, transactions, events, orchestration |
| `infra/` | `application/ports`, `domain/` | React, repositories | Implementations of ports that touch browser APIs or network |
| `features/` | `ui/`, `domain/`, `application/` (services via context), repository **read** methods | `db/`, Dexie, `infra/`, another feature's internals | Screens, forms, feature hooks |
| `ui/` | `domain/` types only | Everything else | Buttons, scales, sliders, layout, charts wrappers |
| `app/` | everything (composition root) | Business logic | Wiring only |

**Read/write split (CQRS-lite).** Reads: feature hooks call repository query methods inside `useLiveQuery`, which keeps
screens live with no event plumbing. Writes: always through an application service, which validates (Zod), runs one
Dexie transaction, stamps metadata, appends the change log, and emits domain events after commit.

### 3.2 Composition root and dependency injection

`app/services.ts` builds an `AppServices` object once and provides it via `ServicesContext`:

```ts
// illustrative
interface AppServices {
  clock: Clock;                 // now(): Date; tz(): string  — injected everywhere instead of Date.now()
  ids: IdGenerator;             // uuid()
  repos: Repositories;          // meals, foods, reactions, dailyHealth, exercise, goals, alerts, dietStages, profile, settings, ...
  events: EventBus<DomainEvent>;
  modules: ModuleRegistry;
  services: {
    meals: MealService; reactions: ReactionService; dailyHealth: DailyHealthService;
    exercise: ExerciseService; goals: GoalService; diet: DietStageService; profile: ProfileService;
    alerts: AlertService; transfer: TransferService; reports: ReportService;
  };
}
```

Tests build the same object with `fake-indexeddb`, a fixed clock, and stub providers.

## 4. Module / folder map

```
src/
  app/                    composition root
    main.tsx  App.tsx  router.tsx  services.ts  providers.tsx
    modules.ts            assembles ModuleRegistry from feature + application + domain contributions
    pwa/                  SW registration, update banner, storage-persist request
  features/               vertical UI slices; each exports ONLY via index.ts
    onboarding/           first-run profile wizard
    profile/              profile + care team editing
    diet-stages/          current stage control, history timeline, stage reference screens
    meals/                quick log, meal form, recents/favorites, "repeat yesterday"
    foods/                catalog, tolerance status + evidence
    reactions/            reaction form, meal suggestions, red-flag inline notice
    daily-health/         daily check-in
    ostomy/               ostomy output section (optional module)
    exercise/             (v2) session log with presets
    goals/                (v2) goal builder, progress, confirm flow
    reports/              (v3) tolerance table, trends
    alerts/               alert inbox (stage notes, red flags)
    ai-notes/             (v3) API-key settings, refinement display
    settings/             modules on/off, units, linking window, data management
    data-transfer/        export / import / delete-all screens
    _shared/              shared feature hooks (useDraft); importable by every feature (spec 001)
    <feature>/
      index.ts            public surface (routes, nav item, check-in section components)
      components/  hooks/  strings.ts  *.test.tsx
  application/
    services/             meal-service.ts, reaction-service.ts, daily-health-service.ts, diet-stage-service.ts, ...
    events/               event-bus.ts, domain-events.ts
    alerts/               alert-pipeline.ts, providers/{rules-stage-check,ai-stage-check,red-flag}.ts
    goals/                goal-runner.ts  (load window → domain evaluate → persist status)
    reports/              report-builder.ts (load → domain correlation/trends → ReportModel)
    transfer/             export-service.ts, import-service.ts, csv/, importers/{v1.ts,...}
    modules/              module-registry.ts, feature-flags.ts
    reconcile.ts          startup / day-rollover / online catch-up jobs
    ports/                clock.ts, ids.ts, ai-stage-note-client.ts, secret-store.ts, file-sink.ts
                          (future) sync-adapter.ts, health-data-source.ts, nutrition-source.ts, scheduler.ts
  domain/                 PURE
    schemas/              common.ts + one file per entity (meal.ts, food.ts, ...), export-envelope.ts
    reference/            diet-stages.ts, symptoms.ts, exercise-presets.ts, units.ts, procedures.ts
    dates/                local-date.ts, day-diff.ts, windows.ts
    units/                convert.ts (volume→ml, mass→g, weight, temperature)
    aggregates/           daily-aggregates.ts (per-localDate rollups used by metrics, trends)
    metrics/              registry.ts + definitions/*.ts
    goals/                evaluate.ts, transitions.ts
    correlation/          exposures.ts, tolerance-table.ts, baseline.ts, wording.ts
    alerts/               stage-rules.ts, red-flag-rules.ts, messages.ts (reviewed static wording)
    merge/                lww.ts (shared by import-merge and future sync)
    transfer/             build-envelope.ts — pure export-envelope builder, reused by db/snapshot.ts and
                          db/recovery.ts (db/ may not import application/) and by application/transfer (spec 001)
    diet/                 stage-at.ts (stageAt, stageOnDate, endOfLocalDay), duration.ts (periodDays),
                          direction.ts (deriveDirection), start-instant.ts (date→instant rule, DST-safe),
                          history-invariants.ts (checkHistoryInvariants, repairHistory, applyHistoryWrites),
                          history-ops.ts (pure planners planInitial/planChange/planEdit/planDelete/planUndo → row
                          writes, each validated against the invariants; spec 003). DietStageService applies a plan
                          in one transaction; job `diet.repairHistory` (wired in app/services.ts) runs
                          repairAfterImport on reconcile triggers `import.completed` and `app.started`
                          (user decision 2026-10-25)
  repositories/
    types.ts              Repository<T>, query interfaces, UnitOfWork
    dexie/                base-repository.ts, meals-repo.ts, foods-repo.ts, ...
  db/
    database.ts           class HealthDb extends Dexie (name is parameterized → per-profile DBs later)
    versions/             v1.ts, v2.ts … (stores + upgrade)
    snapshot.ts           pre-migration / pre-import snapshot into `backups`
    recovery.ts           raw open (no version) for emergency export
  infra/
    anthropic-client.ts   implements AiStageNoteClient
    secret-store.ts       WebCrypto-wrapped API key in `secrets` table
    file-sink.ts          download / Web Share API
    storage-persist.ts    navigator.storage.persist()/estimate()
  ui/                     design-system components (Scale0to10, BigSlider, BottomActionBar, Sheet, Toast…)
  test/
    fixtures/             synthetic data, db/<version>.json, export/v<N>.json golden files
    factories/            buildMeal(), buildReaction()…
    generators/           two-year-dataset.ts (seeded PRNG) for perf tests
    utils/                renderWithServices(), createTestServices()
```

### 4.1 Import boundaries (enforced)
`eslint-plugin-import` `no-restricted-paths` zones encode the table in §3.1 (e.g. `src/domain` cannot import from
`src/{db,repositories,application,infra,features,app,ui}`; `src/features/a` cannot import `src/features/b/**` except
`src/features/b/index.ts`). A lint failure is a blocking review finding.
Spec 001 additions: every feature may import `src/features/_shared` (shared hooks such as `useDraft`); the pure
envelope builder lives in `domain/transfer/` so `db/` can snapshot without importing `application/`. Boundary rules are
verified by `scripts/lint-boundaries.test.ts` (see `DEVELOPMENT.md`).

## 5. Module registry and feature flags (ADR-0002)

Two independent gates decide whether a module is active:

1. **Release flag (build time)** — `import.meta.env.VITE_FLAG_<MODULE>`; lets unreleased v2/v3 code merge to main
   dark. Defined in `application/modules/feature-flags.ts`; removed once the module ships.
2. **Runtime enablement (per user)** — derived default from the profile, overridable in Settings.

```ts
// illustrative
type ModuleId =
  | 'core' | 'diet' | 'meals' | 'reactions' | 'daily-health'      // always on
  | 'ostomy' | 'bowel' | 'exercise' | 'goals' | 'reports' | 'ai-notes';

interface ModuleDefinition {
  id: ModuleId;
  required: boolean;                                   // core modules cannot be disabled
  releaseFlag?: string;                                // build-time gate
  defaultEnabled(profile: PatientProfile | undefined): boolean; // e.g. ostomy: profile.ostomy !== 'none'
  dependsOn?: ModuleId[];                              // goals → (any metric-providing module)
  // contributions (all optional)
  routes?: RouteContribution[];                        // from features/<x>/index.ts
  nav?: NavContribution;
  checkInSections?: CheckInSectionContribution[];      // daily-health renders enabled sections in order
  addSheetTiles?: AddSheetTileContribution[];          // Quick-add sheet (spec 001)
  moreRows?: MoreRowContribution[];                    // rows on the More tab / Settings
  progressSegments?: ProgressSegmentContribution[];    // Progress tab segments (stage, foods, goals, reports)
  todayContributions?: TodayContribution[];            // tally tiles, cards, timeline rows
  metrics?: MetricId[];                                // which registered metrics this module provides
  eventHandlers?: EventHandlerRegistration[];          // from application/
  exportTables?: TableName[];                          // documentation + CSV file list
}

interface ModuleRegistry {
  all(): ModuleDefinition[];
  isEnabled(id: ModuleId): boolean;                    // releaseFlag && (required || settings override ?? defaultEnabled)
  enabled(): ModuleDefinition[];
  subscribe(cb: () => void): () => void;               // re-evaluates when profile/settings change
}
```

- Contributions are assembled in `app/modules.ts` (the only place allowed to import across layers), so `application/`
  never imports `features/`.
- **Disabling a module never deletes or hides its data from export.** It hides UI, stops its event handlers, and removes
  its metrics from the goal builder. Goals that reference a disabled module's metric are shown as "paused (module off)"
  and are not evaluated.
- Ostomy vs bowel: `ostomy` defaults on when `profile.ostomy ∈ {colostomy, ileostomy}`; `bowel` defaults on otherwise
  (including "not answered"); an ostomy change clears the two overrides and flips defaults without touching data (spec 002).
- `ai-notes` is the exception to the override rule: its runtime enablement **is** `settings.ai.enabled` (plus key,
  consent version, online — spec 011); `settings.modules['ai-notes']` is ignored.
- The goal builder, daily check-in, nav bar, and settings screen all render from `registry.enabled()`, so a new module
  (e.g. medications) is added by registering it, not by editing those screens.

## 6. Data flow

### 6.1 Log a meal (v1 rules note; v3 AI refinement)

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant MF as features/meals (MealForm)
  participant MS as application MealService
  participant DS as domain (schemas, stage-at, stage-rules)
  participant TX as repositories (one Dexie tx)
  participant EB as EventBus
  participant AP as AlertPipeline (AI provider)
  participant GR as GoalRunner

  U->>MF: tap Save
  MF->>MS: logMeal(draft)
  MS->>DS: MealSchema.parse(); resolve/create Food per item; stageAt(eatenAt)
  MS->>DS: rulesStageCheck(item, stage, constraints) → StageNote[]
  MS->>TX: put meal + new foods + rule alerts + food.lastUsedAt + change-log rows
  TX-->>MS: committed
  MS-->>MF: { meal, alerts }  (UI shows gentle note immediately; save never blocked)
  MS->>EB: emit meal.saved {mealId, localDate}
  EB-->>AP: (v3, if ai-notes enabled & online) refine pending rule alerts
  AP->>AP: AiStageNoteClient.refine(StageCheckInput) — allowlisted payload only
  AP->>TX: put AI alert (supersedesId → rule alert); mark refinement done/failed
  EB-->>GR: debounced evaluate active goals touching localDate
  GR->>TX: update goal status (active → pending_confirmation)
```

### 6.2 Log a reaction with red-flag check

```mermaid
sequenceDiagram
  actor U as User
  participant RF as features/reactions
  participant RS as ReactionService
  participant RR as reactions/meals repos
  participant RFR as domain red-flag-rules (static)
  U->>RF: open form
  RF->>RR: meals in [now − linkWindow, now]  (index: eatenAt)
  RF-->>U: suggested meals (tap 1..n, "Earlier meal…", or "Not food-related" — one required)
  U->>RF: Save
  RF->>RS: logReaction(draft)
  RS->>RFR: evaluate(reaction, recent context) → RedFlagHit[]
  RS->>RR: tx: put reaction + red_flag alerts (source: static) + change log
  RS-->>RF: { reaction, redFlags }
  RF-->>U: light non-modal inline notice, one static line per rule (no call button; contacts on alert detail)
  RS->>RS: emit reaction.saved → goal runner
```

Red flags for "no BM/gas for N days" are evaluated on `dailyHealth.saved` and by the reconcile job on app start/day
rollover, deduplicated by `(ruleId, localDate)`.

### 6.3 Read path

```mermaid
flowchart LR
  Screen["Today screen"] -->|useLiveQuery| Q1["meals.listByLocalDate(d)"]
  Screen -->|useLiveQuery| Q2["dailyHealth.getByLocalDate(d)"]
  Screen -->|useLiveQuery| Q3["alerts.listUnread()"]
  Q1 & Q2 & Q3 --> IDX[("IndexedDB indexes")]
  Screen -->|pure| AGG["domain buildDailyAggregate(d) → meal count, fluids, protein"]
```

Derived numbers (meals per day, fluid total, protein total, "day N since surgery") are **computed, never stored**, so they
can't go stale when an entry is edited.

## 7. Domain events (ADR-0010)

A tiny typed in-process bus (`application/events/event-bus.ts`, ~40 lines, no dependency).

```ts
// illustrative
type DomainEvent =
  | { type: 'meal.saved' | 'meal.deleted' | 'meal.restored'; id: string; localDate: string }
  | { type: 'reaction.saved' | 'reaction.deleted' | 'reaction.restored'; id: string; localDate: string }
  | { type: 'dailyHealth.saved'; id: string; localDate: string }
  | { type: 'exercise.saved' | 'exercise.deleted' | 'exercise.restored'; id: string; localDate: string }
  | { type: 'dietStage.changed'; entryId: string; stageCode: StageCode }
  | { type: 'food.toleranceChanged'; foodId: string }
  | { type: 'profile.updated' } | { type: 'settings.updated' }
  | { type: 'import.completed'; mode: 'replace' | 'merge' }
  | { type: 'app.started' } | { type: 'app.resumed' }   // visibilitychange → visible, throttled to 1 per 15 min
  | { type: 'day.rolledOver'; localDate: string } | { type: 'network.online' };
```

Rules:
- Emitted **after** the transaction commits; never inside it.
- Handlers are **idempotent** and may be skipped (tab closed, crash). Durable correctness comes from
  `application/reconcile.ts`, which runs on `app.started`, `app.resumed`, `day.rolledOver` (visibilitychange + date
  check) and `network.online`: re-evaluate active goals, evaluate time-based red flags, process alerts with
  `refinementStatus: 'pending'`.
- Anything that must be visible in the save response (rule stage note, red-flag prompt) is computed **synchronously in
  the use case**, not in a handler.
- Handlers belong to modules; the registry only wires handlers of enabled modules.
- Events carry ids and dates only — no health payloads — so they are safe to log in dev.

| Event | Handlers |
|---|---|
| meal.saved/deleted/restored | goals.reevaluate(localDate), ai-notes.refine(meal) |
| reaction.* | goals.reevaluate |
| dailyHealth.saved | goals.reevaluate, redFlags.timeBased |
| exercise.saved/deleted/restored | goals.reevaluate |
| dietStage.changed | goals.reevaluate (milestone), alerts: none retroactive |
| dietStage.cleared | goals.reevaluate (milestone) — an Undo emptied the stage history (spec 003 AC11; user decision 2026-10-25) |
| import.completed | goals.reevaluateAll, seeds.ensure, stage-history repair, reconcile |
| app.started | reconcile, incl. stage-history repair (`diet.repairHistory`, idempotent; user decision 2026-10-25) |
| app.resumed | reconcile (closes reintroduction windows that ended while the app was in the background — spec 009 OQ-6) |

## 8. Goals: metric registry and evaluator (ADR-0004)

**Goals reference metric ids; metrics are pure functions in a registry.** Free-text goals are impossible by construction.

```ts
// illustrative — domain/metrics/registry.ts
type MetricId = string; // 'fluids.ml', 'exercise.minutes', 'reactions.maxSeverity', ...

type DayValue = { value: number | null; partial?: boolean };   // partial: true value ≥ value (lower bound)

interface MetricDefinition<P = unknown> {
  id: MetricId;
  moduleId: ModuleId;                 // registry hides metrics of disabled modules
  labelKey: string;                   // i18n key
  unit: 'ml' | 'g' | 'min' | 'count' | 'steps' | 'score' | 'kg' | 'stageOrder' | 'h' | 'bristol' | 'none';
  kind: 'daily' | 'point' | 'period'; // per-localDate value · latest value at an instant · count over a period
  missingData: 'zero' | 'unknown' | 'zero_if_observed'; // zero_if_observed: 0 on observed days, unknown otherwise
  monotoneWithinDay: boolean;         // an open "today" may satisfy gte/gt early
  goalSelectable: boolean;            // offered in the goal builder (else trends-only)
  paramsSchema: z.ZodType<P>;
  computeDay?(agg: DailyAggregate, params: P): DayValue;
  computePoint?(ds: MetricDataset, at: Instant, params: P): { value: number | null; ref?: EvidenceRef };
  computePeriod?(ds: MetricDataset, range: LocalDateRange, params: P, now: Instant): PeriodResult;
  evidence(ds: MetricDataset, days: LocalDate[], params: P): EvidenceRef[];  // ids shown on confirm screen
}
```

"Logged day" (a.k.a. "observed day") = a `localDate` with ≥ 1 live meal or drink, reaction, `DailyHealth` row, or
exercise session (grill D17); stage changes alone do not make a day logged.

Metric catalog (authoritative list and formulas: spec 009): `meals.count`, `fluids.ml`, `nutrition.proteinG`,
`nutrition.fiberG`, `exercise.minutes` (param activity?), `exercise.steps`, `reactions.maxSeverity` (param symptomGroup?
or symptomCode?), `checkin.<overall|energy|pain|mood|appetite>`, `sleep.hours`, `sleep.quality` (1–4), `bowel.bmCount`,
`bowel.bristolType`, `ostomy.emptyings`, `ostomy.volumeMl`, `body.weight` (point + daily view), `diet.stageOrder`
(point), `food.cleanExposures` (period; params foodId, severityThreshold, onsetWindowMin?, preparation?; value =
current run of consecutive clean exposures ordered by `eatenAt` — a qualifying reaction explicitly linked to a meal
with the food resets it to 0, grill D17/D18).

Goal rules (window semantics) are a closed union, so the evaluator is exhaustive:

| `rule.kind` | Meaning | Example |
|---|---|---|
| `days_meeting` | ≥ `requiredDays` of the last `windowDays` local days satisfy `metric cmp target` | walk ≥ 20 min on 5 of 7 days |
| `every_day` | every day in `[startDate, endDate]` (or rolling N) satisfies | ≥ 1500 ml daily for 7 days |
| `streak` | `days` consecutive **logged** days satisfy; unlogged days are skipped (neither extend nor break) | max reaction severity < 5 for 14 logged days |
| `count` | a `period` metric reaches `target` within the goal period (for `food.cleanExposures`: the current in-a-row run) | eat rice 3× in a row with no reaction ≥ 5 |
| `reach` | a `point` metric satisfies at any time after `startDate`; `diet.stageOrder`: the current stage's `order` ≥ target (stage X or any later stage) | reach Soft stage or later; weight ≥ 60 kg |

`days_meeting`, `every_day`, `streak` accept only `daily` metrics. Day-closure, missing-day, decline-suppression
(`declinedAt`) and archive semantics are specified in spec 009.

Evaluator (`domain/goals/evaluate.ts`) is pure:
`evaluateGoal(goal, dataset, now) → { conditionMet, progress: {current, target, label}, evidence: EvidenceRef[] }`.
Transitions (`domain/goals/transitions.ts`; full table in spec 009): `active → pending_confirmation` when
`conditionMet` (and not suppressed by `declinedAt`); `pending_confirmation → active` if later edits/deletes break the
condition, or on user "Not yet" (sets `declinedAt`); `pending_confirmation → met` **only by user action** (sets `metAt`,
`evidenceIds`); `→ missed` when `endDate` passes unmet (`endedBy: 'window'`) or user ends it (`endedBy: 'user'`); UI
wording neutral ("Ended"); `met` is never changed by the runner (user may "Mark as not met"). `GoalRunner` (application) loads only the
date range each active goal needs and builds `DailyAggregate[]` once per run, shared by all goals.

## 9. Correlation engine (ADR-0009)

Pure module `domain/correlation/`; used by the food-tolerance evidence (v1, D4) and the tolerance table (v3, D14).

**Exposure** = one non-deleted meal containing the food (key = `foodId`) with `percentEaten` absent or > 0.
Multiple items of the same food in one meal = one exposure.

**Followed-by-reaction** for an exposure (ADR-0009 rev 3, grill D18):
- *Linked only*: a non-deleted reaction whose `mealIds` contains the meal. No timing-only attribution.
- Reactions marked **not food-related** (`notFoodRelated = true`, `mealIds = []`) never count.
- Optional `minSeverity` filter (default 1; spec 010 may expose it).
- `W` (setting, default 360 min) is used only for meal suggestions and the reintroduction waiting window (instants,
  DST-safe).

**Rates.**
- Food rate `r_f = k / n` (k exposures followed by a reaction, n exposures).
- Baseline `r_b = K / N` over all eligible meals in the same filter (date range, stage, preparation scope).
- Breakdowns: by `preparation` and by diet stage at `eatenAt` (from stage history), each with its own n.
- Avg severity of following reactions (max severity per exposure, then mean).

**Minimum sample sizes and display.**

| n (exposures) | Display |
|---|---|
| 0 | "Not tried yet" |
| 1–2 | counts only: "Eaten 2 times; a reaction was logged after 1." No percentage. |
| 3–4 | counts + % with "few observations" tag; no baseline comparison |
| ≥ 5 and N ≥ 20 | counts, %, baseline, and a comparison label |

Comparison label uses a Wilson 90 % interval for `r_f`: lower bound > `r_b` → "more often than your overall rate";
upper bound < `r_b` → "less often than your overall rate"; else "similar to your overall rate". No p-values, no
"risk", no colors implying good/bad.

**Wording** (templates in `domain/correlation/wording.ts`, reviewed): *"Reactions were logged after 4 of 5 meals with
yogurt (80%). Across all meals in this period: 12 of 60 (20%)."* Always followed by the caveat *"Meals often contain
several foods; this is an observation to discuss with your care team, not a cause."* Sample size is always visible.

**Performance.** One pass: map meal id → linked reactions: O(M + R). 5k meals / 3k reactions ≈ low tens of ms. The module is pure and serializable, so it can move
into a Web Worker unchanged if a budget in §14 is exceeded.

## 10. Alert pipeline (ADR-0005)

```mermaid
flowchart LR
  subgraph "Stage check (D2)"
    IN["StageCheckInput {foodName, preparation, stageCode, constraints?}"] --> RP["RulesStageNoteProvider (sync, offline)"]
    RP -->|"note | none | unknown"| A1[("Alert source=rules")]
    A1 -->|"refinementStatus=pending"| AIP["AiStageNoteProvider (async, v3, online, key present, module on)"]
    AIP --> A2[("Alert source=ai, supersedesId")]
  end
  subgraph "Red flags (D10)"
    RIN["Reaction / DailyHealth / time-based context"] --> RFR["RedFlagRules (static, reviewed wording)"]
    RFR --> A3[("Alert kind=red_flag source=static")]
  end
```

```ts
// illustrative — application/alerts
interface StageCheckInput {            // THE privacy allowlist; Zod .strict()
  foodName: string; preparation: Preparation; stageCode: StageCode; constraints?: string[]; // constraints only if opted in
}
interface StageNoteProvider {
  id: 'rules' | 'ai';
  isAvailable(ctx: ProviderContext): boolean;              // ai: module on, key set, navigator.onLine
  check(input: StageCheckInput, signal?: AbortSignal): Promise<StageNoteResult>;
}
type StageNoteResult =
  | { outcome: 'typical' } | { outcome: 'unknown' }
  | { outcome: 'not_typical'; messageKey?: string; params?: Record<string, string>; text?: string };
```

- The **rules** provider always runs first, inside `logMeal`, using `Food.earliestStage` vs the stage open at `eatenAt`
  (not "now" — backdated meals use the historical stage) and, if Q5 resolves yes, constraint matches.
- The **AI** provider runs **only after the meal is saved** (from `meal.saved` / reconcile), never inside the form
  before save — no data is sent for items the user may still remove (ruling on spec 011 OQ-1). It refines rule alerts
  with `refinementStatus: 'pending'`, set at creation only for `not_typical`/`unknown` outcomes when AI is available
  (or on but offline); otherwise `skipped`; constraint notes and `typical` are `not_applicable`. It is
  given a `StageCheckInput` built by a single function; the AI client type accepts nothing else, and a unit test asserts
  the serialized request body contains only allowlisted keys.
- AI output is post-filtered: length cap, plain text, and a guard that the note does not contain recommendation verbs
  ("you should eat", dosages); on failure the rule note stands. It is stored as a new Alert (`source: 'ai'`,
  `supersedesId`, `aiModel`, `ruleId: 'stage.ai_refined'`), so the original rule note is preserved for audit and
  export. Results are cached in `aiNoteCache` (Dexie v2) keyed by the canonical input + model.
- Retries: refinement attempts stored on the rule alert (`refinementAttempts`, max 3); retried by reconcile on
  `network.online`/app start; no background sync API.
- `red_flag` alerts are produced only by `RedFlagRules` with `source: 'static'`; the type system disallows an AI
  provider for this kind. Dedup key: `(ruleId, relatedId | localDate)`.
- Future alert kinds (e.g. medication interaction note, reminder) plug in as new providers with their own
  `kind`; the Alert entity and inbox UI are already generic.

## 11. Storage

### 11.1 Dexie schema v1 (all tables known through v3, ADR-0001/0003)
Only **queried** fields are indexed; non-indexed fields can be added later without a Dexie version bump.
Tables for v2/v3 entities are created in v1 (empty) to avoid early version bumps; their non-indexed shape is still
finalized by specs 008/009.

| Table | Primary key | Indexes (Dexie syntax) | Notes |
|---|---|---|---|
| `profile` | `id` | `updatedAt` | singleton, fixed id `"patient-profile"` |
| `settings` | `id` | — | singleton, fixed id `"settings"` |
| `dietStageEntries` | `id` | `startedAt, updatedAt` | exactly one open entry (repo invariant) |
| `foods` | `id` | `nameKey, tolerance, lastUsedAt, seedKey, updatedAt` | `nameKey` = normalized name |
| `meals` | `id` | `eatenAt, localDate, *foodIds, updatedAt` | items embedded; `foodIds` multiEntry |
| `reactions` | `id` | `observedAt, localDate, *mealIds, updatedAt` | |
| `customSymptoms` | `id` | `nameKey, updatedAt` | |
| `dailyHealth` | `id` | `localDate, updatedAt` | one live row per `localDate` (repo upsert) |
| `exerciseSessions` | `id` | `startedAt, localDate, updatedAt` | v2 feature |
| `goals` | `id` | `status, updatedAt` | v2 feature |
| `alerts` | `id` | `createdAt, status, kind, [relatedType+relatedId], refinementStatus, updatedAt` | |
| `changes` | `++seq` | `[entity+entityId], at` | change log (sync-ready), not exported |
| `meta` | `key` | — | deviceId, dbCreatedAt, lastExportAt, migration log |
| `drafts` | `key` | `updatedAt` | autosaved forms; never exported |
| `secrets` | `key` | — | wrapped API key + CryptoKey; never exported/logged/synced |
| `backups` | `id` | `createdAt` | last pre-migration / pre-import snapshot (max 2 kept) |

`deletedAt` is intentionally **not** indexed: IndexedDB can't index `undefined`, and filtering in memory after an
indexed range query is cheap at this scale. Booleans aren't indexable, hence `alerts.status` (`unread|read|dismissed`).

**Ruling:** `aiNoteCache` is **not** in v1. Dexie v2 (ships with spec 011 / v3 release) adds `aiNoteCache: 'key,
createdAt'` with no row transforms — intentionally the first real migration, exercising the snapshot/upgrade path.
ADR-0001 is amended accordingly ("all user-data tables known through v3"; caches are added when their feature ships).

**Drafts ruling:** no age-based purge (the UX rule "never lose a half-entered form" wins). Size is bounded by one draft
per form key; drafts are deleted on save/discard, an edit draft whose entity no longer exists is discarded when opened,
and Delete all removes them.

### 11.2 Repository interface (sync-adapter-ready)

```ts
// illustrative — repositories/types.ts
interface BaseEntity { id: string; createdAt: string; updatedAt: string; tz: string; deletedAt?: string; schemaVersion: number; }

interface Repository<T extends BaseEntity> {
  get(id: string, opts?: { includeDeleted?: boolean }): Promise<T | undefined>;
  getMany(ids: string[]): Promise<T[]>;
  put(entity: T): Promise<T>;                   // stamps updatedAt (and createdAt on insert), appends change row
  softDelete(id: string): Promise<void>;        // sets deletedAt, change row op='delete'
  restore(id: string): Promise<void>;
  // bulk paths used by import/sync — validate, no per-row events
  bulkUpsert(entities: T[], opts: { preserveTimestamps: boolean }): Promise<void>;
  all(opts?: { includeDeleted?: boolean }): Promise<T[]>;
}

interface MealsRepository extends Repository<Meal> {
  listByLocalDate(date: LocalDate): Promise<Meal[]>;
  listBetween(from: Instant, to: Instant): Promise<Meal[]>;        // eatenAt range
  listByFood(foodId: string): Promise<Meal[]>;                     // *foodIds
}

interface UnitOfWork { run<R>(tables: TableName[], fn: () => Promise<R>): Promise<R>; } // wraps db.transaction('rw', …)

// future — application/ports/sync-adapter.ts (NOT built)
interface SyncAdapter {
  push(changes: ChangeRecord[], snapshotOf: (c: ChangeRecord) => Promise<BaseEntity | undefined>): Promise<void>;
  pull(sinceCursor: string | undefined): Promise<{ entities: BaseEntity[]; cursor: string }>;
}
```

All write paths (service, import, future sync) funnel through `base-repository.ts`, which is the single place that
stamps metadata and writes `changes` rows in the same transaction. A sync adapter therefore needs no repository changes:
it reads `changes` since its cursor and merges incoming records with `domain/merge/lww.ts` (the same function import
"merge" mode uses).

### 11.3 Migration strategy (ADR-0011)
1. Each Dexie version is a file `db/versions/vN.ts` exporting `stores` and `upgrade(tx)`; versions are append-only.
2. Before opening a DB whose on-disk version < code version, `db/snapshot.ts` opens it **without** a version
   (dynamic mode), reads all user tables, and writes a JSON snapshot into `backups` (plus offers a download if the
   upgrade later fails).
3. `upgrade(tx)` transforms rows to the new shape and bumps each row's `schemaVersion`; it runs in Dexie's single
   upgrade transaction → all-or-nothing.
4. On failure the app shows a recovery screen: "Your data is safe; export a copy" (via `db/recovery.ts`) — never
   auto-deletes.
5. Each version has a test that loads `test/fixtures/db/v{N-1}.json` into fake-indexeddb at v{N-1}, opens at vN, and
   asserts shapes + counts; the full chain v1→latest is tested too.
6. `db.on('versionchange')` in an old tab closes the DB and asks to reload.
7. `SCHEMA_HISTORY.md` gets an entry per version.

### 11.4 Export / import (ADR-0006)
JSON envelope:

```ts
// illustrative — domain/schemas/export-envelope.ts
interface ExportEnvelopeV1 {
  format: 'healthtracker-export';
  exportVersion: 1;
  appVersion: string; dbVersion: number;
  exportedAt: string; exportedTz: string;
  includesDeleted: true;                          // tombstones included → lossless restore & merge
  tables: {
    profile: PatientProfile[]; settings: Settings[]; dietStageEntries: DietStageEntry[]; foods: Food[];
    meals: Meal[]; reactions: Reaction[]; customSymptoms: CustomSymptom[]; dailyHealth: DailyHealth[];
    exerciseSessions: ExerciseSession[]; goals: Goal[]; alerts: Alert[];
  };
}
```

- Excluded: `changes`, `meta`, `drafts`, `secrets`, `backups`, caches. `settings` excludes AI opt-in secrets by schema.
- Import pipeline: read file → detect `exportVersion` → upgrade chain `importers/v1→v2→…` (pure) to current →
  Zod-validate every record (collect errors, never partial-write) → preview (counts per table, date range, error list)
  → mode **replace** (v1 default; takes a `backups` snapshot first, single transaction) or **merge** (by `id`, LWW on
  `updatedAt`, tie → keep local) → emit `import.completed`.
- Unknown future `exportVersion` → refuse with "update the app first". Validation is **strict**: unknown fields are
  errors, never silently stripped (spec 007 Q-007-2).
- CSV: one file per table (meals flattened to one row per item, with meal columns repeated), deleted rows excluded,
  codes plus human labels; bundled as one `.zip` (candidate dep `fflate`, ~8 kB; decision in spec 007). CSV is
  export-only; JSON is the restore format.
- Golden files `test/fixtures/export/v{N}.json` are kept forever; import of every one is tested.

## 12. IDs, timestamps, timezone, soft deletes, change tracking (ADR-0003, ADR-0008)

| Concern | Convention |
|---|---|
| IDs | UUID v4 via `ids.uuid()`. Exceptions: singletons (`"patient-profile"`, `"settings"`) and `meta`/`drafts`/`secrets` keys |
| Instants | ISO 8601 UTC strings with ms (`2026-10-24T13:05:00.000Z`) — lexicographically sortable, indexable |
| `tz` | IANA zone at entry time (`Intl.DateTimeFormat().resolvedOptions().timeZone`) |
| `localDate` | `YYYY-MM-DD` derived in domain from (instant, tz) at write; recomputed if the instant is edited; indexed; the "day" of record |
| Date-only fields | `surgeryDate`, `dischargeDate`, `DailyHealth.localDate`, goal dates, `plannedReversalDate` are `LocalDate` strings, never converted |
| Day counts | "Day N since surgery" = `calendarDaysBetween(surgeryDate, today)`; **surgery day = Day 0** (ruling; UX D-13, spec 002). Same for "Day N at home" from `dischargeDate`. Hidden when the date is absent |
| Stage at meal | **Derived**, not stamped: `stageAt(dietStageEntries, eatenAt)`. History corrections therefore update meal displays, evidence and breakdowns; Alerts keep their `stageCode` snapshot and are never re-evaluated |
| DST | windows (onset, linking) use instant arithmetic; day bucketing uses stored `localDate` → a 23/25-h day is still one day |
| Travel | history keeps its original `localDate`; display shows the time in the entry's `tz` with a zone hint if it differs from now |
| Soft delete | `deletedAt` set, row kept; reads exclude by default; undo toast restores. **One cascade only:** Alerts are owned by their related entry (`relatedId`, or `relatedParentId` for meal items) — deleting the entry soft-deletes its live alerts in the same tx with the identical `deletedAt`; restore restores exactly those. Every other reference is never rewritten (readers filter, e.g. correlation ignores deleted meals while reactions keep their `mealIds`) |
| Tombstones | kept indefinitely (needed for merge/sync) |
| Delete all | `db.close()` → `Dexie.delete()` → clear `localStorage`/`sessionStorage` → delete any Cache Storage entries that are **not** the Workbox precache → `/welcome`. The precached app shell is kept (holds no data) so the app still works offline (ruling on spec 007 Q-007-3) |
| Change tracking | every write: `updatedAt` stamped + `changes` row `{seq, entity, entityId, op: put|delete|restore, at, deviceId}` in the same tx; `deviceId` generated once into `meta` |
| Concurrency | single writer in practice; merge/sync conflicts resolved LWW by `updatedAt`, tie-break `deviceId` |

## 13. PWA and service worker

- `vite-plugin-pwa`, `registerType: 'prompt'`, precache the built app shell (JS/CSS/HTML/fonts/icons) only.
- **No runtime caching of data or API responses**; the Anthropic request is network-only and never cached.
- Update flow: new SW installs and waits → non-modal "Update available" banner → user taps "Update" →
  `skipWaiting` + reload. Never auto-reload while a form is open (drafts are autosaved anyway). After reload, Dexie
  opens and migrations run (with snapshot, §11.3).
- `navigator.storage.persist()` requested after onboarding; Settings shows persistence status and "last export N days
  ago" (passive in-app indicator, not a notification — D15). Rationale: iOS Safari may evict storage of sites not
  added to the home screen; the installed PWA plus persistence plus exports are the defense.
- Manifest: standalone display, portrait, theme colors for light/dark, maskable icons bundled.
- Hosting: any static HTTPS host. Required headers (with `<meta>` CSP fallback):
  `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:;
  font-src 'self'; connect-src 'self' https://api.anthropic.com; worker-src 'self'; object-src 'none';
  base-uri 'self'; frame-ancestors 'none'`, plus `Referrer-Policy: no-referrer`.

## 14. Performance budget (≈ 2 years of data)

Reference dataset (generated by `test/generators/two-year-dataset.ts`): 730 days, 5,000 meals / 10,000 items,
600 foods, 3,000 reactions, 730 daily check-ins, 1,500 exercise sessions, 20 goals, 5,000 alerts, 30,000 change rows.
Expected DB size < 20 MB.

| Operation | Budget (mid-range phone) | Mechanism |
|---|---|---|
| Cold start to interactive | < 2.0 s | initial JS < 250 kB gz; reports/charts lazy |
| Save meal (tap → note shown) | < 100 ms | single tx, no network on save path |
| Today screen queries | < 50 ms | `localDate` indexes |
| Food search/autocomplete | < 30 ms per keystroke | in-memory list of foods (≤ 1–2k) loaded once, `nameKey` prefix |
| Reaction meal suggestions | < 30 ms | `eatenAt` range |
| Evaluate all active goals | < 100 ms | one aggregate build per run, ranged loads |
| Food tolerance table (full history) | < 500 ms | O(n log n) sweep; Web Worker if > 200 ms measured |
| Trends (2 years) | < 300 ms compute, chart downsampled to ≤ 365 points/series | weekly buckets beyond 6 months |
| Export JSON | < 3 s | streamed per table into Blob |
| Import (validate + replace) | < 5 s | one bulk tx per table group |

A Vitest perf smoke test runs domain functions on the reference dataset with generous CI thresholds (×3) to catch
regressions in complexity, not micro-timings.

## 15. Security of the API key (ADR-0012)

- Entered by the user in `features/ai-notes` settings; validated with a minimal test call only on explicit "Test key".
- Stored in the `secrets` table, encrypted with AES-GCM using a **non-extractable** WebCrypto key also stored in
  IndexedDB. Honest limitation: this protects against the key appearing in raw IndexedDB dumps, exports, and logs; it
  does not protect against code running in the app's origin — which is why CSP forbids third-party scripts and the app
  has no third-party runtime code.
- Never exported, never in the change log, never in `drafts`, never logged, never in URLs; shown masked (last 4 chars).
  "Remove key" deletes the secret row. "Delete all my data" removes it.
- Request: `fetch('https://api.anthropic.com/v1/messages')` with `x-api-key`, `anthropic-version`, and
  `anthropic-dangerous-direct-browser-access: true`; `AbortController` timeout 8 s; model id is a constant in
  `infra/anthropic-client.ts` (overridable in settings for model retirement). Errors → rule note stays; status shown
  calmly ("Couldn't refine this note; the built-in note is shown").
- The AI provider is unavailable unless: module enabled, key present, user has accepted the one-time data-sharing
  explainer listing exactly what is sent.

## 16. Testing architecture

| Level | Location / tool | Scope |
|---|---|---|
| Domain unit | `src/domain/**/*.test.ts`, Vitest | metrics, evaluator, transitions, correlation, wording, dates/DST, units, stage rules, red-flag rules, LWW merge |
| Repository integration | `src/repositories/**/*.test.ts` + `fake-indexeddb` | indexes, soft delete/restore, change-log rows, singleton/upsert invariants |
| Migration | `src/db/versions/*.test.ts` | fixture v{N-1} → vN, full chain, failure leaves old DB intact |
| Export/import | `src/application/transfer/*.test.ts` | golden file per `exportVersion`, round trip (export → import → deep-equal), merge LWW |
| Application services | `src/application/**/*.test.ts` | use cases with real Dexie (fake-indexeddb), fixed clock, stub AI client; events emitted after commit |
| Privacy | `ai-stage-check.test.ts` | serialized request body keys ⊆ allowlist; no request when key/module/consent missing |
| Components | RTL, `renderWithServices()` | forms validate with entity Zod schemas; query by role/label |
| E2E | Playwright 390×844 | flows in `testing.md`; a route guard fails the test on any request not to the app origin (Anthropic mocked only in the v3 AI test); one run with `context.setOffline(true)` |
| Boundaries | ESLint `no-restricted-paths` | layer rules in §3.1 |
| Perf smoke | `src/test/perf/*.test.ts` | §14 dataset |

Factories (`buildMeal`, `buildReaction`, …) produce valid entities by parsing through the real Zod schemas, so fixtures
can't drift from the model.

## 17. Scalability and future features

Nothing here is built now. Each row names the extension point that already exists so the feature is additive.

| Future feature | Extension point(s) | What would be added | Needs ADR? |
|---|---|---|---|
| Encrypted cloud backup | Export envelope (§11.4), `FileSink` port | Passphrase-encrypted export (AES-GCM, PBKDF2/Argon2) → Web Share / user-chosen storage; restore via existing import | Yes (privacy rule) |
| Multi-device sync | `changes` log, `SyncAdapter` port, `domain/merge/lww.ts`, UUIDs, tombstones, `deviceId` | Adapter + E2E-encrypted transport; natural-key merge for `dailyHealth.localDate` and singletons | Yes |
| Doctor PDF summary | `ReportService` → `ReportModel` (pure data), care team in profile | Print stylesheet (`window.print()`, no dep) or lazy PDF lib consuming the same model | No (if no dep) |
| Health-app import (Capacitor) | `HealthDataSource` port; `ExerciseSession.source` + `externalId`; module registry | Capacitor shell around the same build; plugin implements the port; dedupe on `externalId` (index added in a Dexie bump) | Yes (native wrapper) |
| Nutrition database lookup | `NutritionSource` port; `Food.nutritionSource {provider, ref, retrievedAt}` | Lookup provider; values cited per privacy rule | Yes (network call) |
| Reminders / notifications | Module registry contributions; `Scheduler` port; events | Local notifications (Capacitor or Notification API); reverses D15 | Yes (product + platform) |
| New modules (medications, ostomy detail, wound care…) | Module registry; metric registry; event handlers; check-in sections; Alert `kind` | New tables via Dexie bump, new metrics, optional alert provider | Usually no; schema change is spec + migration |
| Multiple profiles / caregiver | `HealthDb` name parameterized (`healthtracker-<profileId>`); composition root builds services per DB | Tiny profile directory DB + profile switcher; isolation by database, so no `profileId` column migration | Yes |
| Localization | Codes stored, labels resolved at render (ADR-0013); `strings.ts` per feature; message keys on Alerts; `Intl` formatting | Swap `strings.ts` for a catalog (e.g. i18next or `@formatjs`), add locale packs incl. reviewed safety wording | No |
| Larger data / heavier analytics | Pure domain + `DailyAggregate` abstraction | Web Worker for reports; optional materialized `dailyAggregates` table rebuilt from events | No |
| Alternative storage (SQLite in Capacitor) | Repository interfaces; Dexie confined to `db/` + `repositories/dexie/` | New repository implementations; reactive reads via a live-query adapter | Yes |

**Guardrails that keep this true:** domain stays pure; nothing outside `db/` and `repositories/dexie/` imports Dexie;
derived values are computed, not stored; every write goes through the base repository; reference content is code,
not data; the export envelope is versioned and all prior versions stay importable.

## 18. Risks

| Risk | Mitigation |
|---|---|
| iOS storage eviction / device loss | Installed PWA, `storage.persist()`, export indicator, JSON import |
| Failed migration | Snapshot before upgrade, atomic upgrade tx, recovery export screen, chain tests |
| AI note sounding like advice | Typed minimal payload, post-filter, rule note retained, wording reviewed, never for red flags |
| Correlation over-interpreted | Minimum n, counts always shown, Wilson-based neutral labels, fixed caveat |
| Goals flapping as data is edited | `pending_confirmation` + user confirm; `met` never auto-reverts |
| Over-engineering a single-user app | Registry and events are small hand-written modules; no DI framework, no state library, no SDKs |

## 19. Rulings log (rev 2, 2026-10-24)
| Conflict (raised in) | Ruling | Recorded in |
|---|---|---|
| `aiNoteCache` in v1 vs v2 (000 OQ-000-7) | Dexie v2 with spec 011; v1 has no caches | §11.1, ADR-0001 |
| Draft retention (000 OQ-000-2, 001 OQ-001-2) | No age purge; one draft per form key | §11.1, DATA_MODEL §3.13 |
| Cascade of alerts on entry delete (000 OQ-000-1, 004 B9, 005 B6, 006 B5) | Alerts are owned dependents and follow soft delete/restore (same `deletedAt`); no other cascades | §12, ADR-0003 |
| "Not food-related" reactions in correlation (004 Q-004-5, 005 Q-005-6, 009 OQ-3, 010 OQ-2) | Excluded; timed matching removed entirely — explicit links only (grill D18, ADR-0009 rev 3) | §9, ADR-0009 |
| SW cache purge on Delete all (007 Q-007-3) | Keep precache; delete non-precache caches | §12 |
| Meal stage stamping (003 OQ-003-5) | Derived via `stageAt`; Alerts snapshot `stageCode` | §12, ADR-0007 |
| Surgery fields required vs skippable setup (002 OQ-002-1) | Optional; `surgeryDate ≤ today` kept | DATA_MODEL §3.1 |
| Stage invariant vs skippable stage step (003 OQ-003-1) | Zero entries until first set, then exactly one open; `direction` always derived | DATA_MODEL §3.3 |
| Day counter Day 0 vs Day 1 (000 OQ-000-6) | Surgery day = Day 0 | §12 |
| AI refinement before vs after save (011 OQ-1) | After save only | §10, ADR-0005 |
| Module gate for AI (011 OQ-3) | `settings.ai.enabled` is the switch | §5 |
| Extra registry contributions (001 OQ-001-4) | Added: `addSheetTiles`, `moreRows`, `progressSegments`, `todayContributions` | §5 |
| `app.resumed` event (009 OQ-6) | Added; triggers reconcile, throttled 15 min | §7, ADR-0010 |
| Strict import validation (007 Q-007-2) | Strict | §11.4, ADR-0006 |
| `painLocation` rename (005 Q-005-4) | Keep name; also holds bleeding location | DATA_MODEL §3.7 |
| Care-team `role` shape (002 OQ-002-5) | Single string: preset code or free text | DATA_MODEL §3.1 |
| Default AI model (011 OQ-4) | `DEFAULT_AI_MODEL` constant (candidate `claude-haiku-4-5`, verified at build); override under Advanced | §15 |

## ADR index
| ADR | Title |
|---|---|
| [0001](../adr/0001-pwa-local-first-dexie.md) | PWA with local-first IndexedDB via Dexie |
| [0002](../adr/0002-layered-architecture-module-registry.md) | Layered architecture and module registry |
| [0003](../adr/0003-sync-ready-data-conventions.md) | Sync-ready data conventions |
| [0004](../adr/0004-metric-registry-for-goals.md) | Metric registry for goals |
| [0005](../adr/0005-alert-provider-pipeline-hybrid-ai.md) | Alert provider pipeline with hybrid AI |
| [0006](../adr/0006-export-import-versioning.md) | Export/import format and versioning |
| [0007](../adr/0007-meal-aggregate-and-food-catalog.md) | Meal aggregate with embedded items; every item links a Food |
| [0008](../adr/0008-time-and-timezone-handling.md) | Time, timezone, and local-date handling |
| [0009](../adr/0009-correlation-method.md) | Correlation method and observation wording |
| [0010](../adr/0010-domain-events-and-reconciliation.md) | In-process domain events plus reconciliation |
| [0011](../adr/0011-pwa-update-and-migration-safety.md) | PWA update strategy and migration safety |
| [0012](../adr/0012-api-key-storage-and-network-policy.md) | API key storage and network policy |
| [0013](../adr/0013-reference-content-as-code.md) | Reference content as code; codes in the database |
| [0014](../adr/0014-login-sync-service.md) | Service and encryption design for login and syncing (not built yet) |
| [0015](../adr/0015-styling-with-tailwind-and-shadcn.md) | Styling with Tailwind and copied shadcn styles |
