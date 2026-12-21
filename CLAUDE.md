# HealthTracker — Project Guide for Claude

## What we're building
A personal, phone-first health journal for a post-surgery (lower abdominal) cancer survivor who is relearning
which foods they tolerate. The app records data; it does **not** give medical advice.

Core capabilities:
1. **Meal log** — food, preparation method, quantity (+ unit), brand (optional), time.
2. **Meal reactions** — symptoms tied to a meal (type, severity 0–10, onset delay, duration, notes).
3. **Daily health state** — energy, pain, sleep, mood, bowel function, weight, hydration, free-text notes.
4. **Exercise log** — activity, duration, intensity, steps/distance (optional), how it felt.
5. **Goals** — measurable goals bound to logged data; the app evaluates them and marks them met.
6. **Reporting & correlation** — trends, food ↔ reaction correlation, export (CSV/JSON) for the care team.
7. **Patient profile & diet stages** — surgery scenario (procedure, surgery/discharge dates, ostomy, constraints,
   care team) and a 7-stage diet history (NPO → Regular) that can move in any direction.

**Product decisions from discovery are in `docs/discovery/grill-notes.md` (D1–D16) — read it before specs or design.**
Releases: v1 log-first MVP → v2 exercise + goals → v3 reports + AI stage notes (see `docs/ROADMAP.md`).

## Tech stack (decided)
- **PWA**: React 18 + TypeScript (strict) + Vite, installable to the home screen, works fully offline.
- **Storage**: local-first IndexedDB via Dexie. Versioned schema with migrations. No backend.
- **AI (v3 only)**: Claude API for stage-check notes, minimal payload, user's own key — see `health-data-privacy.md`.
- **State**: React Query–style hooks over Dexie (`dexie-react-hooks` / `useLiveQuery`); keep global state minimal.
- **Validation**: Zod schemas are the single source of truth for entity shapes.
- **Charts**: Recharts (or lightweight SVG) for reports.
- **Testing**: Vitest + React Testing Library + `fake-indexeddb`; Playwright for E2E at a mobile viewport.
- **Tooling**: ESLint + Prettier, `vite-plugin-pwa` for service worker/manifest.

Expected commands (create them when scaffolding):
```
npm run dev | build | preview | test | test:e2e | lint | typecheck
```

## Delivery workflow
Each feature moves through these stages. Use the named agent/skill for each stage.

| Stage | Who | Output |
|---|---|---|
| 1. Discover | `agent-business-analyst` | User stories + acceptance criteria |
| 2. Specify | `spec-writer` skill | `docs/specs/NNN-<slug>.md` |
| 3. Challenge | `grill-me-skill` | Open questions resolved in the spec |
| 4. Design UX | `agent-ux-designer` | `docs/ux/NNN-<slug>.md` |
| 5. Architect | `agent-architect` | Design section in spec + ADRs in `docs/adr/` |
| 6. Plan | `execution-plan-writer` skill | `docs/plans/NNN-<slug>-plan.md` |
| 7. Track | `agent-project-manager` | `docs/ROADMAP.md`, status updates |
| 8. Build | `agent-developer` | Code + tests |
| 9. Review | `code-reviewer` + `regression-impact-analyzer` skills | `docs/reviews/` notes, fixes |
| 10. Document | `agent-tech-writer` + `platform-docs` skill | User guide, `docs/platform/` |

Small fixes may skip stages 1–6, but never skip review and tests.

## Rules
Detailed rules live in `.claude/rules/` and apply to all work:
- `health-data-privacy.md` — data stays on device, export only by explicit user action, no medical advice.
- `coding-standards.md` — TypeScript, React, file layout, naming.
- `data-model.md` — entities, IDs, timestamps, units, migrations.
- `testing.md` — what must be tested and how.
- `ux-accessibility.md` — one-handed mobile use, low-energy users, a11y.
- `workflow.md` — branching, commits, definition of done, doc locations.

## Non-negotiables
- Never lose user data. Every schema change ships with a tested migration and an export path.
- The app never recommends foods, doses, or treatments. It shows the user's own data and patterns,
  labeled as observations to discuss with their care team.
- Logging a meal must take under 30 seconds on a phone.
