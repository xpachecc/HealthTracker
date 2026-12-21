# 000 — HealthTracker application overview (master spec)
Status: Draft   ·   Milestone: v1–v3 (umbrella)   ·   Updated: 2026-10-24

> Umbrella spec for the whole app. Feature specs 001–011 **inherit every requirement in §"Cross-cutting
> requirements"** and the global ACs (G-AC*) below; they only add feature detail. Authoritative sources, in order of
> precedence when they disagree: product intent → [`grill-notes.md`](../discovery/grill-notes.md) (D1–D16);
> data → [`DATA_MODEL.md`](../platform/DATA_MODEL.md) + [ADRs](../adr/); interaction → [`000-app-ui.md`](../ux/000-app-ui.md)
> (cited below as "UX §n"); architecture → [`ARCHITECTURE.md`](../platform/ARCHITECTURE.md) ("ARCH §n").
> This spec references those documents rather than restating them; conflicts found are logged in Open questions.

## Problem
A person recently home after lower-abdominal cancer surgery must relearn which foods they tolerate while moving through
physician-directed diet stages (NPO → Regular). Today that knowledge lives in memory and scraps of paper, so patterns
between meals, symptoms, daily wellbeing and activity are lost, and the care team gets anecdotes instead of data. The
user is often tired, in pain and using one thumb, so any tool must be faster than not logging (< 30 s per meal),
private (data never leaves the phone unasked), and must never pretend to give medical advice.

## Goals / Non-goals
**Goals**
1. A phone-first, installable, fully offline personal health journal covering: patient profile, diet stages + history,
   meals (food, preparation, quantity + unit, brand), reactions, daily health check-in, exercise (v2), goals evaluated
   from data (v2), reports and food ↔ reaction observations (v3), export/import.
2. Durable, lossless local storage for ≥ 2 years of data, with a user-controlled backup/restore path.
3. Observations shown with sample sizes, labeled as observations to discuss with the care team.
4. A stable skeleton (5-tab nav, routes, module registry) so v2/v3 are additive (UX G5).

**Non-goals (all releases unless an ADR/spec reverses them)**
- Medical advice, diagnosis, food recommendations, automatic diet-stage changes, automatic tolerance status.
- Reminders/notifications (D15), multi-device sync, accounts, backend, analytics/telemetry.
- Doctor PDF summary, health-app import, nutrition-database lookup (ROADMAP "Not planned").
- Multiple users/profiles on one device (D5).

## Personas & context
| Persona | Context | Implication |
|---|---|---|
| **Patient (primary, only user)** | Post-op (e.g. LAR, colectomy, APR, Whipple, hysterectomy), possibly with a temporary ostomy; logs 6–12×/day, often reclined, one-handed, fatigued, sometimes anxious (UX §1) | Thumb-zone actions, ≥ 48 px targets, defaults everywhere, calm copy, nothing blocks saving |
| **Care team (indirect)** | Surgeon, oncologist, nurse, dietitian; sees exports (CSV/JSON) and the patient's screen at appointments | Readable codes + labels in CSV, care-team contacts in export header and red-flag prompt, honest sample sizes |
| **Future maintainer / agent** | Implements specs 001–011 through the workflow in `CLAUDE.md` | Every requirement testable; layer boundaries lint-enforced |

Jobs/moments and measurable UX goals G1–G6 are defined in UX §1 and are binding.

## Release plan & spec index
Release scope from D16 and [`ROADMAP.md`](../ROADMAP.md). Feature-spec links for 004–011 are written by parallel
writers; slugs below are provisional until those files land (see OQ-000-12).

| Spec | Feature | Release | Depends on | Primary routes (UX §4.2) | Modules (ARCH §5) |
|---|---|---|---|---|---|
| [000](000-application-overview.md) | Application overview (this doc) | all | — | — | — |
| [001](001-project-scaffold.md) | Project scaffold: Vite PWA, Dexie v1, registry, event bus, shell + nav, SW, CSP, lint, tests, CI | v1 | — | `/today` shell, `/journal`, `/progress`, `/more`, `/more/preferences`, `/more/about` | `core` |
| [002](002-patient-profile.md) | Patient profile: first-run setup, profile & care-team editing, day counters, module defaults | v1 | 001 | `/welcome`, `/setup/*`, `/more/profile`, `/more/care-team` | `core`, `ostomy`, `bowel` (defaults) |
| [003](003-diet-stages.md) | Diet stages: reference content, current stage, change, history | v1 | 001 (002 for setup step 3) | `/setup/stage`, `/progress/stage`, `/progress/stage/change`, `/progress/stage/entry/:entryId`, `/more/stages` | `diet` |
| [004](004-meal-log.md) | Meal log + food catalog + rule stage notes + food tolerance status | v1 | 003 | `/log/meal/*`, `/progress/foods*`, `/alerts*` | `meals` |
| [005](005-reactions.md) | Reactions with meal suggestions + red-flag prompt | v1 | 004 | `/log/reaction/*`, `/more/symptoms` | `reactions` |
| [006](006-daily-checkin.md) | Daily check-in (scales, sleep, bowel/ostomy, body, fluids) | v1 | 002 | `/log/checkin/:date` | `daily-health`, `bowel`, `ostomy` |
| [007](007-export-import.md) | Export (CSV/JSON) + JSON import + delete all | v1 | 002–006 | `/more/data` | `core` |
| [008](008-exercise-log.md) | Exercise log with presets | v2 | 001 | `/log/exercise/*` | `exercise` |
| [009](009-goals.md) | Goals (4 types) + evaluator + confirm | v2 | 004–008 | `/progress/goals*` | `goals` |
| [010](010-reports.md) | Reports: tolerance table, trends with stage markers | v3 | 004–006 | `/progress/reports*` | `reports` |
| [011](011-ai-stage-notes.md) | AI-refined stage notes (Claude API, minimal payload, user key) | v3 | 004 | `/more/ai` | `ai-notes` |

**Release gates.** v1 ships when 001–007 meet their ACs and G-AC1–G-AC14 pass. v2 code may merge earlier behind
`VITE_FLAG_EXERCISE` / `VITE_FLAG_GOALS`; v3 behind `VITE_FLAG_REPORTS` / `VITE_FLAG_AI_NOTES` (ADR-0002 §4).
A release removes its flags once its specs are Implemented.

## User stories & acceptance criteria (global)
These are inherited by every feature spec; each feature spec's test plan must include the feature-specific instance
where marked "per feature".

### S1 — As the patient, I want my data to stay on my phone, so that my health information is private
- [ ] G-AC1: Given any v1/v2 build, When an E2E run exercises every route with a route guard on the Playwright
  context, Then zero requests go to any origin other than the app origin.
- [ ] G-AC2: Given a v3 build with AI notes off, no key, or no consent, When a meal is logged, Then no request is made
  to `https://api.anthropic.com` (ADR-0012); with all three present, Then the request body keys ⊆
  `StageCheckInput` allowlist (ADR-0005) — tested in spec 011.
- [ ] G-AC3: Given any screen, When it displays or navigates to an entry, Then `location.href` and `document.title`
  contain only static segments, UUIDs and `YYYY-MM-DD` dates (UX §4.2) and no food names, symptoms or values — per feature.
- [ ] G-AC4: Given the production build, When response headers / meta CSP are inspected, Then they equal the policy in
  ARCH §13 (`connect-src 'self' https://api.anthropic.com`, `script-src 'self'`, …) and `Referrer-Policy: no-referrer`.

### S2 — As the patient, I want to never lose an entry, so that my record is trustworthy
- [ ] G-AC5: Given any write, When it commits, Then the entity has `updatedAt` stamped and exactly one `changes` row
  in the same transaction (ADR-0003); if the transaction aborts, neither exists — per entity.
- [ ] G-AC6: Given any entry form with unsaved input, When the app is closed and reopened, Then the draft is offered
  ("Continue your … from <time>?") with all entered values (UX §7) — per form.
- [ ] G-AC7: Given a user deletes an entry, When they tap Undo within the ≥ 10 s snackbar, Then the entry is restored
  unchanged except `updatedAt`, and the deletion is a soft delete (`deletedAt`) in any case — per entity.
- [ ] G-AC8: Given any Dexie version bump, When the app opens a DB at the previous version, Then a `backups` snapshot
  exists before the upgrade runs, and a failing upgrade leaves the previous DB readable and shows the recovery screen
  (ADR-0011).
- [ ] G-AC9: Given a JSON export from any released `exportVersion`, When imported in replace mode into an empty DB and
  exported again, Then all user tables deep-equal the original (ignoring `exportedAt`) (ADR-0006).

### S3 — As the patient, I want the app to work without internet, so that I can log anywhere
- [ ] G-AC10: Given the app was opened once online, When the device is offline (`context.setOffline(true)`) and the
  app is relaunched, Then all v1 flows (log meal, log reaction, check-in, change stage, export) complete.

### S4 — As a tired, one-handed user, I want fast, accessible screens, so that logging is not a burden
- [ ] G-AC11: Given every route at 360×740 and 390×844, When axe-core runs, Then there are no serious/critical
  violations, and every interactive element is ≥ 48×48 CSS px (UX §3.4) — per screen.
- [ ] G-AC12: Given the two-year synthetic dataset (ARCH §14), When the perf smoke suite runs, Then each budget in
  §"Performance budgets" passes (×3 tolerance in CI).
- [ ] G-AC13: Given system text size 200%, When each v1 screen renders, Then no text is clipped and no horizontal
  scroll appears at 360 px width — per screen.

### S5 — As the patient, I want the app never to tell me what to eat or do medically, so that I follow my care team
- [ ] G-AC14: Given the source tree, When the copy lint (`npm run lint:copy`) scans every `strings.ts` and
  `domain/alerts/messages.ts`/`domain/correlation/wording.ts`, Then none contain the banned insight words from UX §9
  rule 1 ("causes", "triggers", "because of", "safe", "unsafe", "should", "recommend", "improving", "worsening"), except
  entries on a reviewed allowlist (e.g. the disclaimer sentence "doesn't … recommend foods").

## Cross-cutting requirements (inherited by all feature specs)

### CC-1 Privacy & data location
- All rules in [`health-data-privacy.md`](../../.claude/rules/health-data-privacy.md) apply verbatim. Single permitted
  network call is the v3 AI stage note (ADR-0005, ADR-0012); any other origin requires a new ADR.
- No health data in URLs, `document.title`, `console.*`, error text, SW caches, filenames (UX §4.2, §6.12).
- `console.*` is forbidden in production code by ESLint (`no-console: error`) except a dev-only logger that strips
  payloads; domain events carry ids/dates only (ADR-0010).
- Synthetic fixtures only.

### CC-2 Safety wording
- Journal, not a medical device. Copy rules: UX §9 (voice, do/don't table, rules 1–10).
- Observations always state count + "of n" + window (ADR-0009). Fixed caveat on every correlation view.
- Red flags (D10, D17): static wording from `domain/alerts/messages.ts`, shown as a light, dismissible, non-modal
  inline notice after save (one short line per rule), no call button / `tel:` link (UX D-8), never AI, stored as
  `Alert{kind:'red_flag', source:'static'}`. Thresholds: grill Q1 resolved 2026-10-24 — proposed values adopted as
  v1 defaults in `RED_FLAG_THRESHOLDS` (specs 005/006); not a release blocker (MVP is for personal use).
- Stage notes (D2): informative, never block saving, stored as `Alert{kind:'stage_note'}` (spec 004).
- The app never sets `DietStageEntry`, `Food.tolerance`, or `Goal.metAt` without an explicit user action.
- D1 reference content is labeled "General guidance — follow your care team's instructions." (UX §9 rule 4).

### CC-3 Accessibility & UX
- [`ux-accessibility.md`](../../.claude/rules/ux-accessibility.md) + UX §3.4 and §8. Where UX is stricter it wins
  (48 px targets vs 44 px rule).
- Visible labels, radiogroup semantics for scales, focus to `h1` on route change, sheets trap focus, reduced-motion,
  WCAG 2.2 AA in light and dark, no color-only meaning, no red for health values (UX §3.1).
- Every destructive action has Undo (single entries) or a confirm (bulk/irreversible) (UX §7).

### CC-4 Offline & PWA
- Precache app shell only; no runtime caching of data or API responses; `registerType: 'prompt'`; never auto-reload
  while a form is open (ADR-0011, ARCH §13). Detailed in spec 001.

### CC-5 Performance budgets (ARCH §14, reference dataset = 730 days / 5,000 meals / 3,000 reactions …)
| Operation | Budget (mid-range phone; CI ×3) |
|---|---|
| Cold start to interactive | < 2.0 s; initial JS < 250 kB gzip |
| Save meal (tap → note shown) | < 100 ms |
| Today screen queries | < 50 ms |
| Food search per keystroke | < 30 ms |
| Reaction meal suggestions | < 30 ms |
| Evaluate all active goals | < 100 ms |
| Food tolerance table | < 500 ms |
| Trends (2 years) | < 300 ms compute; ≤ 365 points/series |
| Export JSON | < 3 s |
| Import (validate + replace) | < 5 s |
| Meal log end-to-end (human) | ≤ 30 s any known-food meal; ≤ 3 taps/≤ 10 s repeat (UX G1) |

### CC-6 Data durability, migrations & export impact
- Common fields, soft delete, change log, LWW merge: ADR-0003, DATA_MODEL §1.2, §5.
- Every feature spec has an **"Export/migration impact"** paragraph stating: tables/fields added, whether a Dexie
  version bump is needed (only for index changes — data-model rule), whether `exportVersion` changes (only when the
  exported shape changes — ADR-0006), CSV columns added, and fixtures to add (`src/test/fixtures/db/`, `…/export/`).
- Derived values (`localDate`, `Meal.foodIds`, meal counts, fluid/protein totals, day counters, stage-at-time) are
  computed, never stored or imported (DATA_MODEL §5 inv. 9).
- `navigator.storage.persist()` requested after onboarding; "Last backup" age shown passively (UX §6.12).

### CC-7 Time & timezone (ADR-0008)
- Instants: ISO UTC with ms + `tz`. Timed entities store derived `localDate`. Date-only concepts are `LocalDate`
  strings, never converted through UTC. Hour windows use instant arithmetic; day windows iterate `LocalDate`s.
- "Today" = `localDateOf(clock.now(), clock.tz())`. Domain code never calls `Date.now()`; tests use a fixed `Clock`.
- A date picked in a date-only UI for an instant field (e.g. backdated stage start) maps to a defined instant per
  feature spec (003 defines it for stages).
- Entries display in their own `tz` with a zone hint when it differs from the device (UX §7).

### CC-8 Module toggles (ADR-0002, ARCH §5)
- Runtime enablement = `releaseFlag && (required || settings.modules[id] ?? defaultEnabled(profile))`.
- Screens render nav items, check-in sections, Add-sheet tiles, goal metrics and settings rows from
  `registry.enabled()` — no hard-coded module checks in features.
- Disabling a module never deletes data or removes it from export; its handlers stop; goals using its metrics show
  "paused (module off)".
- Profile-derived defaults are defined in spec 002 (ostomy ↔ bowel).

### CC-9 Alert pipeline (ADR-0005, ARCH §10)
- One `Alert` entity for stage notes and red flags; `dedupKey` prevents duplicate live alerts.
- Anything the user must see immediately (rule stage note, red-flag prompt) is computed synchronously in the use case
  and returned with the save result; async refinement (v3) is additive and never delays save.
- Alerts snapshot `stageCode` at check time; later stage-history edits do not re-evaluate existing alerts
  (ARCH §7 "alerts: none retroactive").

### CC-10 Events & reconciliation (ADR-0010, ARCH §7)
- Services emit `DomainEvent`s **after commit**; handlers idempotent and module-scoped; UI never subscribes (reads via
  `useLiveQuery`).
- `application/reconcile.ts` runs on `app.started`, `day.rolledOver`, `network.online` and is the durability
  mechanism (goal re-evaluation, time-based red flags, pending AI refinements).

### CC-11 Reference content & codes (ADR-0013)
- DB stores codes; labels in per-feature `strings.ts`. Codes and metric ids are persistent contracts — renaming or
  removing one requires a migration.

## Data
This spec introduces no entities. The full model is [`DATA_MODEL.md`](../platform/DATA_MODEL.md) (Dexie schema v1,
`exportVersion` 1). Ownership of entities by spec:

| Table (DATA_MODEL §) | Owner spec | Notes |
|---|---|---|
| `profile` (§3.1) | 002 | singleton `"patient-profile"` |
| `settings` (§3.2) | 001 (creates defaults); 002/005/011 add behavior | singleton `"settings"` |
| `dietStageEntries` (§3.3) | 003 | |
| `foods` (§3.4), `meals` (§3.5–3.6) | 004 | |
| `reactions` (§3.7), `customSymptoms` (§3.8) | 005 | |
| `dailyHealth` (§3.9) | 006 | |
| `exerciseSessions` (§3.10) | 008 | table exists from Dexie v1 |
| `goals` (§3.11) | 009 | table exists from Dexie v1 |
| `alerts` (§3.12) | 004 (stage notes), 005/006 (red flags), 011 (AI) | |
| `changes`, `meta`, `drafts`, `secrets`, `backups` (§3.13) | 001 (`secrets` used by 011) | never exported |

Settings fields proposed by these specs (non-indexed → no Dexie bump; pending architect update of DATA_MODEL §3.2):
`theme: 'system'|'light'|'dark'` (001), `dayCounters: { sinceSurgery: boolean; atHome: boolean }` (002).

## Behavior & rules
- **First launch**: no `profile` row (or `onboardingCompletedAt` absent) → every route redirects to `/welcome`, or to
  the first incomplete setup step if setup was started (UX §4.2; spec 002).
- **Default route** after setup: `/today`.
- **Day boundary**: a `day.rolledOver` event fires when the app becomes visible and today's `LocalDate` differs from
  the last seen one (stored in memory; reconcile also runs on `app.started`).
- **Edge cases inherited by every feature**: empty state (one calm sentence + one action, UX §7), backdated entries
  (allowed everywhere, `localDate` from entry instant), soft-deleted rows excluded from reads, offline (no change),
  DST (23/25-h days remain one day), travel (entry keeps its original `localDate`).

## UX notes
Master UI: [`docs/ux/000-app-ui.md`](../ux/000-app-ui.md). Binding items: 5-slot nav fixed from v1 (D-1), routes
(§4.2, D-2), design tokens (§3.1–3.3), core components (§3.5), global states (§7), copy rules (§9), decisions D-1…D-22
(§11). Per-feature UX docs `docs/ux/NNN-*.md` only add deltas.

## Safety & privacy
See CC-1, CC-2. Highest-risk surfaces and their owners: red-flag notice (005/006 — final v1 wording, Q1 resolved), stage notes
(004, 011), correlation/evidence wording (004, 010), goal confirm (009), AI payload (011), export files in plain text
(007 — warn before sharing; encrypted export is a future ADR).

## Technical Design
The architect's design is complete; feature specs summarize and link rather than re-derive.
- **Stack & constraints**: ARCH §1–2, ADR-0001 (PWA, Dexie 4, no backend).
- **Layers & boundaries**: ARCH §3–4, ADR-0002; ESLint `import/no-restricted-paths` zones (ARCH §4.1).
- **Composition root**: `app/services.ts` builds `AppServices` (clock, ids, repos, events, modules, services) provided via
  `ServicesContext` (ARCH §3.2).
- **Module registry & flags**: ARCH §5; assembled in `app/modules.ts`.
- **Data flow**: ARCH §6 (log meal, reaction + red flag, read path).
- **Events/reconcile**: ARCH §7, ADR-0010. **Goals**: ARCH §8, ADR-0004. **Correlation**: ARCH §9, ADR-0009.
  **Alerts**: ARCH §10, ADR-0005. **Storage/migrations/export**: ARCH §11, ADR-0003/0006/0011.
  **Time**: ARCH §12, ADR-0008. **PWA/CSP**: ARCH §13, ADR-0011/0012. **Perf**: ARCH §14. **API key**: ARCH §15.
  **Testing**: ARCH §16. **Future extension points**: ARCH §17.

## Test plan
### Strategy (applies to all specs; [`testing.md`](../../.claude/rules/testing.md), ARCH §16)
| Level | Tool / location | Required for |
|---|---|---|
| Domain unit | Vitest, `src/domain/**/*.test.ts` | every pure function incl. DST/midnight/empty/small-n |
| Repository integration | Vitest + `fake-indexeddb` | indexes, soft delete/restore, change-log rows, singleton/one-open/one-per-day invariants |
| Application service | Vitest + fake-indexeddb + fixed `Clock` + stub ports | use cases; events only after commit |
| Migration | `src/db/versions/*.test.ts` | each Dexie version + full chain |
| Export/import | `src/application/transfer/*.test.ts` | golden file per `exportVersion`, round trip |
| Component | RTL via `renderWithServices()` | form validation, key interactions, query by role/label |
| E2E | Playwright 390×844 and 360×740, axe | flows in `testing.md` + offline run + network guard |
| Boundaries / copy | ESLint (`npm run lint`), `lint:copy` | layer rules, banned words |
| Perf smoke | `src/test/perf/*.test.ts` | CC-5 budgets on the two-year dataset |

Definition of done per `workflow.md`: `npm run lint && npm run typecheck && npm test` green; E2E green for touched flows.

### Global AC → test map
| AC | Test(s) |
|---|---|
| G-AC1 | `e2e/network-guard.spec.ts` — `page.route('**/*')` fails on non-app origin; runs all v1 flows |
| G-AC2 | `application/alerts/providers/ai-stage-check.test.ts` (spec 011); `e2e/ai-notes.spec.ts` (v3) |
| G-AC3 | `e2e/privacy-urls.spec.ts` — after each flow assert URL regex `^/[a-z/-]*(/[0-9a-f-]{36}|/\d{4}-\d{2}-\d{2})*` and generic title |
| G-AC4 | `scripts/check-csp.test.ts` — parses `dist/index.html` meta CSP + `public/_headers` against ARCH §13 string |
| G-AC5 | `repositories/dexie/base-repository.test.ts` — put/softDelete/restore stamp + change row; forced abort leaves neither |
| G-AC6 | per-form RTL draft test + `e2e/drafts.spec.ts` (reload mid-form) |
| G-AC7 | per-entity service test (softDelete/restore) + RTL Undo snackbar test |
| G-AC8 | `db/versions/v{N}.test.ts`, `db/snapshot.test.ts`, `db/recovery.test.ts` |
| G-AC9 | `application/transfer/round-trip.test.ts` with `test/fixtures/export/v1.json` |
| G-AC10 | `e2e/offline.spec.ts` |
| G-AC11 | `e2e/a11y.spec.ts` (axe per route, target-size check via bounding boxes) |
| G-AC12 | `test/perf/*.test.ts` |
| G-AC13 | `e2e/text-scale.spec.ts` (root font-size 200%, assert `scrollWidth ≤ clientWidth`) |
| G-AC14 | `scripts/lint-copy.test.ts` + `npm run lint:copy` in CI |

## Glossary
| Term | Meaning |
|---|---|
| Diet stage | One of 7 physician-directed stages (`npo` … `regular`), reference content D1; spec 003 |
| Stage entry | A `DietStageEntry` row: one stage period with `startedAt`/`endedAt?` |
| Open entry | The stage entry without `endedAt` = current stage |
| Stage note | Informative `Alert{kind:'stage_note'}` when a logged food isn't typical for the stage open at `eatenAt` |
| Red flag / care prompt | Static `Alert{kind:'red_flag'}` advising contact with the care team (D10) |
| Reaction | One symptom observation, optionally linked to 0..n meals |
| Linking window | Look-back for meal suggestions and the reintroduction waiting window (correlation uses explicit links only, D18); `settings.reactionWindowMinutes` (default 360) |
| Exposure | A live meal containing a food with `percentEaten` absent or > 0 (ADR-0009) |
| Tolerance status | User-set `Food.tolerance`: tolerated / caution / avoid ("Avoid for now") / not_tried |
| Check-in | The `DailyHealth` row for a `localDate` |
| Module | A `ModuleDefinition` in the registry; may be required or optional |
| `localDate` | `YYYY-MM-DD` day of record derived from instant + `tz` |
| Day N since surgery | `differenceInCalendarDays(today, surgeryDate)`; surgery day = Day 0 (spec 002) |
| Reconcile | Startup/day-rollover/online catch-up job converging derived state |
| LWW | Last-writer-wins merge by `updatedAt`, tie-break `deviceId` |

## Open questions
Consolidated. Grill Q1–Q5 carried with current status; new items are prefixed by originating spec.

| # | Question | Owner | Resolution |
|---|---|---|---|
| Q1 | Exact red-flag thresholds (temp, days without BM/gas, vomiting count) and final wording | User (specs 005/006) | **Resolved 2026-10-24 (grill D17):** proposed thresholds adopted as v1 defaults; light non-modal inline notice; wording in spec 005 B7 / UX §6.6; not a release blocker |
| Q2 | Seed food catalog contents and earliest-stage tags | spec 004 | Open (proposal: start from D1 key-food lists; `seedKey` per ADR-0007) |
| Q3 | Reaction linking window default and adjustability | spec 005 | Proposed: 360 min default (DATA_MODEL §3.2), user choice 4/6/8/12 h (UX D-14); range 60–1440 in schema |
| Q4 | API key storage, entry/removal, error behavior | ADR | **Resolved by ADR-0012**: `secrets` table, AES-GCM under non-extractable WebCrypto key, Settings → AI notes paste/test/remove, 8 s timeout, rule note stays on error, 401 → no retry. UX details in spec 011 |
| Q5 | Do v1 rule stage notes consider diet constraints? | spec 004 | Open (ADR-0005 supports either; UX Q-UX-10 proposes yes, as a separate sentence) |
| OQ-000-1 | UX says "deleting the related entry soft-deletes its alerts" (UX §6.9) vs ADR-0003 "no cascading deletes — readers filter". | Architect / spec 004 | **Architect ruling (rev 2):** UX/specs 004–006 win — Alerts are owned dependents and follow the entry's soft delete/restore (same `deletedAt`); ADR-0003 amended; no other cascades. |
| OQ-000-2 | `drafts` purge after 7 days (DATA_MODEL §3.13) vs UX Q-UX-7 "no silent expiry" and rule "never lose a half-entered form". | Architect | **Architect ruling:** no age purge; one draft per form key (ARCH §11.1). |
| OQ-000-3 | Settings lacks `theme` (UX §6.12 Preferences) and day-counter toggles (UX "Day counter shows"). | Architect | **Done:** `theme`, `dayCounters` added to DATA_MODEL §3.2. |
| OQ-000-4 | PatientProfile required fields vs skippable setup steps; `surgeryDate ≤ today` vs UX "future date allowed with note". | Architect / user | **Architect ruling:** clinical profile fields optional; `surgeryDate ≤ today` kept (DATA_MODEL §3.1). |
| OQ-000-5 | DATA_MODEL inv. 4 "exactly one open stage entry once onboarding completes" vs skippable setup stage step and "No diet stage set yet" empty state. | Architect | **Architect ruling:** zero entries until first stage set, then exactly one open (DATA_MODEL §3.3, inv. 4). |
| OQ-000-6 | ARCH §12 says day count "+1 rule set in spec 002" vs UX D-13 "surgery date = Day 0". | spec 002 | **Architect ruling:** surgery day = Day 0 (ARCH §12, ADR-0008). |
| OQ-000-7 | ADR-0001 "v1 schema declares every table known through v3" vs ARCH §11.1 "`aiNoteCache` added in Dexie v2". | Architect | **Architect ruling:** ARCH wins — `aiNoteCache` in Dexie v2; ADR-0001 amended. |
| OQ-000-8 | Update prompt placement: ADR-0011 "non-modal banner" vs UX §7 "row on More: An update is ready. [Restart app]". | UX / spec 001 | Spec 001 uses the UX row on More (non-modal, satisfies ADR) |
| OQ-000-9 | Bleeding symptom (UX D-5), vomiting count (D-7), `entryGroupId` (D-4) — data-model additions | Specs 005 + architect | **Done:** `entryGroupId`, `vomitCount`, `pain_site.bleeding` (confirmed by the user 2026-10-24, D17) in DATA_MODEL §2/§3.7. |
| OQ-000-10 | `tel:` links anywhere? (UX Q-UX-2 / D-8) | User | Open; default plain text everywhere |
| OQ-000-11 | No UX exists for module on/off toggles (ARCH §5 says Settings renders them). | UX | Spec 002 proposes a "Tracking sections" group in `/more/preferences`; UX doc to add |
| OQ-000-12 | Provisional slugs for spec links 004–011 | Spec writers 004–011 | Confirm/fix links when those files land |
| OQ-000-13 | Goal semantics (spec 009 OQ-1/2/4) | User | **Resolved 2026-10-24 (grill D17):** streaks count logged days only; reintroduction = N times in a row (qualifying reaction resets to 0); stage milestone met at stage X or any later stage (`DietStage.order`) |
