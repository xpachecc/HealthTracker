# Implementation Plan — HealthTracker (master tracker)
Updated: 2026-10-24 · Source specs: [docs/specs/000–011](../specs/000-application-overview.md) · Written with `execution-plan-writer`

This is the top-level, phased checklist for building the whole application. Each feature has its own detailed plan
(tasks with files, tests, and the acceptance criteria they satisfy). **Tick tasks in the feature plan; tick the phase
box here when every task in that phase is done.** Every acceptance criterion in every spec is mapped to at least one
task in the "AC coverage" table of its plan.

> **Scope change (user decision 2026-11-10):** v1 is simplified to meals ↔ symptoms. Phase 1 keeps 001–007 (all built)
> and adds **012 Food & symptom summary** ([plan](012-food-symptom-summary-plan.md)). **Phases 2 and 3 (008–011) are
> moved to the Future roadmap in `docs/ROADMAP.md`** and are not scheduled; their plans stay as-is for later. Lighter
> process for the rest of v1: one final code review covering 007 and 012.

## Overall progress
| Release phase | Features | Tasks | Est. sessions | Status |
|---|---|---|---|---|
| Phase 1 — v1 Log-first MVP | 001–007 | 159 | ~41 | Not started |
| Phase 2 — v2 Activity & goals | 008–009 | 49 | ~13 | Not started |
| Phase 3 — v3 Insight | 010–011 | 41 | ~13 | Not started |
| **Total** | 11 | **249** | **~67** | |

A "session" is one focused working session with Claude Code (~2–3 hours). Estimates are rough.

## Build order & dependencies
```mermaid
flowchart LR
  P0[Phase 0<br/>Prerequisites] --> S001[001 Scaffold]
  S001 --> S002[002 Profile]
  S001 --> S003[003 Diet stages]
  S003 --> S004[004 Meal log]
  S002 --> S004
  S004 --> S005[005 Reactions]
  S002 --> S006[006 Check-in]
  S005 --> S007[007 Export/Import]
  S006 --> S007
  S007 --> G1{v1 release gate}
  G1 --> S008[008 Exercise]
  S008 --> S009[009 Goals]
  S009 --> G2{v2 release gate}
  G2 --> S010[010 Reports]
  G2 --> S011[011 AI notes]
  S010 --> G3{v3 release gate}
  S011 --> G3
```
002 and 003 can be built in either order (002's setup step 3 uses a stub until 003's stage picker lands).
005 and 006 can be built in either order. 010 and 011 are independent of each other.

## Phase 0 — Prerequisites
- [x] P0-1 Node.js LTS (≥ 20) and npm installed; `git` installed — build workspace: Node 22.23, npm 10.9, git 2.43 (2026-10-24). Your Mac needs Node ≥ 20 to run the app locally.
- [x] P0-2 `git init` in the HealthTracker folder; first commit of docs + `.claude/` — done in the build workspace (baseline commit 0eb139e). Remote: github.com/xpachecc/HealthTracker, pushed by the user from their Mac after each phase sync.
- [ ] P0-3 Claude Code opened in the folder; `/agents` lists the 6 agents and the 6 skills are available
- [x] P0-4 Resolve the spec gaps marked **before** below (or accept the plans' stated defaults) — user accepted all plan defaults (2026-10-24). WebKit E2E: configured as planned; run on the user's Mac if it can't be installed in the build workspace.

## Phase 1 — v1 Log-first MVP
#### 001 — 001 Project scaffold
Plan: [001-project-scaffold-plan.md](001-project-scaffold-plan.md) · Spec: [../specs/001-project-scaffold.md](../specs/001-project-scaffold.md) · 29 tasks · ~7 sessions

- [x] 001-0 Branch `feat/001-project-scaffold` created, plan status → In progress
- [x] 001-A Phase A — Toolchain, boundaries & CI (5 tasks)
- [x] 001-B Phase B — Schemas, Dexie v1 & repositories (high-risk: `src/db`, export envelope) (8 tasks)
- [x] 001-C Phase C — Application core (6 tasks)
- [x] 001-D Phase D — App shell, UI kit & PWA (7 tasks)
- [x] 001-E Phase E — Build checks, E2E & docs (3 tasks)
- [x] 001-R `code-reviewer` clean · `regression-impact-analyzer` run (if db/domain/shared ui touched)
- [ ] 001-✓ Definition of Done met · spec ACs checked · ROADMAP status → Done

#### 002 — 002 Patient profile
Plan: [002-patient-profile-plan.md](002-patient-profile-plan.md) · Spec: [../specs/002-patient-profile.md](../specs/002-patient-profile.md) · 21 tasks · ~5 sessions

- [x] 002-0 Branch `feat/002-patient-profile` created, plan status → In progress
- [x] 002-A Phase A — Schema & domain (4 tasks)
- [x] 002-B Phase B — Repository, service & registry (5 tasks)
- [x] 002-C Phase C — Hooks & first-run UI (6 tasks)
- [x] 002-D Phase D — Profile, care team, Today & Preferences UI (4 tasks)
- [x] 002-E Phase E — E2E & docs (2 tasks)
- [x] 002-R `code-reviewer` clean · `regression-impact-analyzer` run (if db/domain/shared ui touched)
- [ ] 002-✓ Definition of Done met · spec ACs checked · ROADMAP status → Done

#### 003 — 003 Diet stages
Plan: [003-diet-stages-plan.md](003-diet-stages-plan.md) · Spec: [../specs/003-diet-stages.md](../specs/003-diet-stages.md) · 16 tasks · ~4 sessions

- [x] 003-0 Branch `feat/003-diet-stages` created, plan status → In progress
- [x] 003-A Phase A — Reference content & domain (5 tasks)
- [x] 003-B Phase B — Repository, service & module (3 tasks)
- [x] 003-C Phase C — Hooks & UI (6 tasks)
- [x] 003-D Phase D — E2E & docs (2 tasks)
- [x] 003-R `code-reviewer` clean · `regression-impact-analyzer` run (if db/domain/shared ui touched)
- [ ] 003-✓ Definition of Done met · spec ACs checked · ROADMAP status → Done

#### 004 — 004 Meal & drink log, food catalog, stage-check notes, food tolerance
Plan: [004-meal-log-plan.md](004-meal-log-plan.md) · Spec: [../specs/004-meal-log.md](../specs/004-meal-log.md) · 31 tasks · ~8 sessions

- [x] 004-0 Branch `feat/004-meal-log` created, plan status → In progress
- [x] 004-A Phase A — Schemas, vocabularies & seed catalog (3 tasks)
- [x] 004-B Phase B — Pure domain logic (6 tasks)
- [x] 004-C Phase C — Repositories & application services (8 tasks)
- [x] 004-D Phase D — Meal logging hooks & UI (8 tasks)
- [x] 004-E Phase E — Foods screens, E2E, fixtures & docs (7 tasks; E7 added 2026-10-26)
- [x] 004-R `code-reviewer` clean · `regression-impact-analyzer` run (if db/domain/shared ui touched)
- [ ] 004-✓ Definition of Done met · spec ACs checked · ROADMAP status → Done

#### 005 — 005 Reactions (symptoms) with recent-meal suggestions and red-flag care prompts
Plan: [005-reactions-plan.md](005-reactions-plan.md) · Spec: [../specs/005-reactions.md](../specs/005-reactions.md) · 21 tasks · ~6 sessions

- [x] 005-0 Branch `feat/005-reactions` created, plan status → In progress
- [x] 005-A Phase A — Schemas & symptom reference (2 tasks)
- [x] 005-B Phase B — Pure domain rules (3 tasks)
- [x] 005-C Phase C — Repositories & application services (5 tasks)
- [x] 005-D Phase D — Reaction hooks & UI (7 tasks)
- [x] 005-E Phase E — Cross-spec checks, E2E, fixtures & docs (4 tasks)
- [x] 005-R `code-reviewer` clean · `regression-impact-analyzer` run (if db/domain/shared ui touched)
- [ ] 005-✓ Definition of Done met · spec ACs checked · ROADMAP status → Done

#### 006 — 006 Daily check-in (scales, sleep, bowel/ostomy, body, fluids)
Plan: [006-daily-checkin-plan.md](006-daily-checkin-plan.md) · Spec: [../specs/006-daily-checkin.md](../specs/006-daily-checkin.md) · 18 tasks · ~5 sessions

- [x] 006-0 Branch `feat/006-daily-checkin` created, plan status → In progress
- [x] 006-A Phase A — Schema & reference content (2 tasks)
- [x] 006-B Phase B — Pure domain logic (3 tasks)
- [x] 006-C Phase C — Repository, service & reconcile (4 tasks)
- [x] 006-D Phase D — Check-in hooks & UI (6 tasks)
- [x] 006-E Phase E — Fixtures, E2E & docs (3 tasks)
- [x] 006-R `code-reviewer` clean · `regression-impact-analyzer` run (if db/domain/shared ui touched)
- [ ] 006-✓ Definition of Done met · spec ACs checked · ROADMAP status → Done

#### 007 — 007 Export (JSON + CSV), JSON import (replace / merge), delete all my data
Plan: [007-export-import-plan.md](007-export-import-plan.md) · Spec: [../specs/007-export-import.md](../specs/007-export-import.md) · 23 tasks · ~6 sessions

- [x] 007-0 Branch `feat/007-export-import` created, plan status → In progress
- [x] 007-A Phase A — Envelope, validation & merge domain (4 tasks)
- [x] 007-B Phase B — Export services (JSON + CSV) (6 tasks)
- [x] 007-C Phase C — Import, undo & delete-all services (6 tasks)
- [x] 007-D Phase D — Data screen UI (4 tasks)
- [x] 007-E Phase E — Golden fixtures, E2E & docs (3 tasks)
- [x] 007-R `code-reviewer` clean · `regression-impact-analyzer` run (if db/domain/shared ui touched)
- [ ] 007-✓ Definition of Done met · spec ACs checked · ROADMAP status → Done

#### 012 — Food & symptom summary
Plan: [012-food-symptom-summary-plan.md](012-food-symptom-summary-plan.md) · Spec: [../specs/012-food-symptom-summary.md](../specs/012-food-symptom-summary.md) · 3 tasks · ~1 session
- [x] 012-0 Branch `feat/012-food-symptom-summary` created
- [x] 012-A Phase A — Summary, list UI, E2E (3 tasks)
- [x] 012-R Final v1 code review (covers 007 + 012)

#### v1 release gate
- [ ] G1-1 Full E2E suite green at mobile viewport, including one offline run — Chromium 160/160 incl. offline (2026-11-10); WebKit run pending on the user's Mac
- [x] G1-2 Export → delete all → import round-trip restores everything (spec 007) — round-trip unit tests + E2E 007-E2
- [ ] G1-3 Installed to the iPhone home screen and used for one full day (meals, symptoms, check-in)
- [x] G1-4 `docs/USER_GUIDE.md` written (`agent-tech-writer`); `docs/platform/` updated (`platform-docs`)
- [ ] G1-5 Tag `v1.0.0`; ROADMAP v1 rows → Done

## Phase 2 — v2 Activity & goals — MOVED TO FUTURE ROADMAP (2026-11-10)
#### 008 — 008 Exercise log with presets
Plan: [008-exercise-log-plan.md](008-exercise-log-plan.md) · Spec: [../specs/008-exercise-log.md](../specs/008-exercise-log.md) · 20 tasks · ~5 sessions

- [ ] 008-0 Branch `feat/008-exercise-log` created, plan status → In progress
- [ ] 008-A Phase A — Domain: schema, presets, defaults, aggregates (4 tasks)
- [ ] 008-B Phase B — Repository, service, red flag, module wiring (4 tasks)
- [ ] 008-C Phase C — Log form, drafts, detail/edit/delete (5 tasks)
- [ ] 008-D Phase D — Day views, module toggle, export (4 tasks)
- [ ] 008-E Phase E — E2E, performance, docs (3 tasks)
- [ ] 008-R `code-reviewer` clean · `regression-impact-analyzer` run (if db/domain/shared ui touched)
- [ ] 008-✓ Definition of Done met · spec ACs checked · ROADMAP status → Done

#### 009 — 009 Goals: four types, metric registry, evaluator, confirm flow
Plan: [009-goals-plan.md](009-goals-plan.md) · Spec: [../specs/009-goals.md](../specs/009-goals.md) · 29 tasks · ~8 sessions

- [ ] 009-0 Branch `feat/009-goals` created, plan status → In progress
- [ ] 009-A Phase A — Schemas, metric catalog, exposures (6 tasks)
- [ ] 009-B Phase B — Evaluator, transitions, copy (6 tasks)
- [ ] 009-C Phase C — Repository, services, runner, hooks (6 tasks)
- [ ] 009-D Phase D — Goals UI (7 tasks)
- [ ] 009-E Phase E — Export/import, E2E, perf, docs (4 tasks)
- [ ] 009-R `code-reviewer` clean · `regression-impact-analyzer` run (if db/domain/shared ui touched)
- [ ] 009-✓ Definition of Done met · spec ACs checked · ROADMAP status → Done

#### v2 release gate
- [ ] G2-1 Export from v1 imports cleanly into v2; goals evaluate on imported data
- [ ] G2-2 E2E: create each of the 4 goal types and see one reach "Looks like you met this — confirm?"
- [ ] G2-3 User guide + platform docs updated; tag `v2.0.0`

## Phase 3 — v3 Insight — MOVED TO FUTURE ROADMAP (2026-11-10)
#### 010 — 010 Reports: food tolerance table and trends with stage markers
Plan: [010-reports-plan.md](010-reports-plan.md) · Spec: [../specs/010-reports.md](../specs/010-reports.md) · 19 tasks · ~6 sessions

- [ ] 010-0 Branch `feat/010-reports` created, plan status → In progress
- [ ] 010-A Phase A — Domain: exposures, tolerance table, wording (4 tasks)
- [ ] 010-B Phase B — Domain: trend series, stage markers, summary (3 tasks)
- [ ] 010-C Phase C — Report service, worker port, module and hooks (3 tasks)
- [ ] 010-D Phase D — Reports UI (5 tasks)
- [ ] 010-E Phase E — Perf, bundle, E2E, docs (4 tasks)
- [ ] 010-R `code-reviewer` clean · `regression-impact-analyzer` run (if db/domain/shared ui touched)
- [ ] 010-✓ Definition of Done met · spec ACs checked · ROADMAP status → Done

#### 011 — 011 AI-refined stage-check notes
Plan: [011-ai-stage-notes-plan.md](011-ai-stage-notes-plan.md) · Spec: [../specs/011-ai-stage-notes.md](../specs/011-ai-stage-notes.md) · 22 tasks · ~7 sessions

- [ ] 011-0 Branch `feat/011-ai-stage-notes` created, plan status → In progress
- [ ] 011-A Phase A — Dexie v2 migration and schema additions (high risk) (3 tasks)
- [ ] 011-B Phase B — Domain: allowlist, prompt, guard, rate limits (4 tasks)
- [ ] 011-C Phase C — Infra, repositories, services, pipeline (7 tasks)
- [ ] 011-D Phase D — UI: AI settings, consent, note display (4 tasks)
- [ ] 011-E Phase E — Privacy suite, E2E, upgrade rehearsal, docs (4 tasks)
- [ ] 011-R `code-reviewer` clean · `regression-impact-analyzer` run (if db/domain/shared ui touched)
- [ ] 011-✓ Definition of Done met · spec ACs checked · ROADMAP status → Done

#### v3 release gate
- [ ] G3-1 Dexie v1 → v2 upgrade rehearsed on a copy of real (exported) data with no loss
- [ ] G3-2 Privacy suite proves only allowlisted fields are ever sent to the Claude API
- [ ] G3-3 Reports render within the performance budget on ~2 years of synthetic data
- [ ] G3-4 User guide + platform docs updated; tag `v3.0.0`

## Spec gaps found while planning
The plan writers did not invent behavior for these; each plan lists them under "Risks" with a default.
Resolve with `spec-writer` (small spec edits) at the point shown.

| ✓ | Gap | Affects | Resolve | Default if not resolved |
|---|---|---|---|---|
| [ ] | **Journal tab has no owning spec** (day list, filters, search) and the **Alerts inbox** has no ACs | 004–006, 008 | **before 004** — add a small spec 012 "Journal & Alerts", or fold into 004 | Plans add minimal row contributions only |
| [ ] | `db/` may not import the export envelope builder; `features/_shared` (`useDraft`) not in folder layout | 001 | before 001-B | Plan places them per its Risks note |
| [ ] | Onboarding step 3 completion not recorded; "Restore from backup" in setup depends on 007 | 002 | before 002-C | Restore link hidden until 007 |
| [ ] | `import.completed` → reconcile wiring unowned; no reviewed stage description text beyond D1 | 003 | before 003-B | Use D1 text verbatim |
| [ ] | Post-save landing and "+ Log that meal" return path after a reaction | 005 | before 005-D | Return to Today |
| [ ] | Reconcile window (today+yesterday) vs red-flag look-back (2 days); no UI to delete a check-in | 006 | before 006-C | Extend reconcile to 2 days; no delete UI |
| [ ] | Food usage counts after import not defined in 004 | 007 | before 007-C | Recompute from meals after import |
| [ ] | 008 OQ-1 text still "conditional"; module definition lacks Journal contributions | 008 | before 008-B | Assume yes; add `journalContributions` |
| [x] | Exercise red-flag rule id differed from spec 005 | 008 | **Resolved 2026-10-24** — uses `redflag.severe_pain` | — |
| [ ] | "This week" (UX) vs rolling 7 days (spec); weight-goal comparators | 009 | before 009-A | Rolling 7 days per spec |
| [ ] | "One of 8" vs 9 preparation codes | 010 | before 010-A | Use all 9 codes |
| [ ] | Cache-key hashing needs WebCrypto (infra, not domain); v2 schema can't be feature-flagged | 011 | before 011-A | Hash in infra; ship schema with 011 |

## How to work through this with Claude Code
1. Open the feature plan, e.g. `docs/plans/001-project-scaffold-plan.md`.
2. Ask `agent-developer` to implement the next unchecked phase. It ticks tasks in the feature plan as it goes.
3. At the end of each feature: run `code-reviewer` and (when relevant) `regression-impact-analyzer`, then tick the
   phase boxes and the Done line here.
4. Ask `agent-project-manager` for a status report at any time — it reads these checkboxes.
