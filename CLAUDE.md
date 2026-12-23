# HealthTracker

A personal, phone-first health journal for a cancer survivor recovering from lower
abdominal surgery and relearning which foods they tolerate. It records data. It
does **not** give medical advice. Correct, tested, private, and easy to undo
matter more than fast.

- **Built (v1):** profile, diet stages, meals and foods, symptoms linked to meals,
  daily check-in, export and restore, and the food and symptom summary.
- **Planned, not scheduled:** exercise, goals, reports, AI stage notes. Status and
  order are in `docs/ROADMAP.md`.
- **Decisions behind the product:** `docs/discovery/grill-notes.md`. Read it before
  writing a spec or designing a screen.

## Never break these

1. Never lose user data. Every schema change ships with a tested migration and an
   export path.
2. The app never recommends foods, doses, or treatments. It shows the user's own
   data as observations to discuss with their care team.
3. Data stays on the device. Any new network use needs a decision record.
4. Logging a meal takes under 30 seconds on a phone.
5. **A push to `main` publishes the live app.** Work on a branch, and go live only
   through `/release`.

## Technology

React 18, strict TypeScript, Vite PWA, Dexie over IndexedDB, Zod, Vitest, and
Playwright. No backend. Commands, release flags, and test helpers are in
`docs/platform/DEVELOPMENT.md`. Layers are in `docs/platform/ARCHITECTURE.md`. If
`node_modules/` is missing, run `npm ci` first.

## Pick the route by size

| Size | Examples | Route |
|---|---|---|
| Small | Wording, contained bug | `/fix-bug` or a direct edit, then checks and `/code-review` |
| Medium | New screen or list | `/write-spec`, `/write-plan`, `/build-feature`, `/review-build`, `/release`, `/close-feature` |
| Large or risky | New module, stored data changes | Medium route, plus `/design-architecture` before the spec and `/check-readiness` before the build |

Anything touching `src/db/`, entity schemas, export or import, the service worker,
the API key, network access, or medical wording is large, however few lines
change. Say which size you chose and why. The user can overrule it.

Use at any point: `/grill-me` to settle unclear decisions, `/design-ui` for
screens, `/update-docs` when behavior changes.

## Approvals

The user approves three things: the spec, the plan, and each release. Keep going
between them unless you are blocked. Only the user can approve. Record the
approval, with the date, in the file's status. Never mark your own work approved.

## Rules

1. Read the code you will change, and find what calls it, before editing.
2. Change only what the task needs. Put other ideas in `docs/ROADMAP.md`.
3. Follow the patterns already in the project. Ask before adding a dependency.
4. Write tests with the code, not after it. Never weaken, skip, or delete a test
   to make a change pass.
5. Run `bash scripts/check.sh quick` as you go, `full` before you say something is
   done, and `all` (adds browser tests) when a screen changes and before review.
6. Report what you ran and what happened. If something wasn't checked, say so.
7. Stop and ask when the spec and plan disagree, a step is unclear, or a fix
   isn't obvious.

Detailed rules are in `.claude/rules/`. File locations, Git, and the definition of
done are in `workflow.md` there.

## Older documents

Specs and plans 000 to 012 were written with an earlier set of skills. Keep their
format, and use the new templates only for new files. Specs 000 to 011 say
"Draft" because their status was never updated. `docs/ROADMAP.md` is right about
what is done. Before building 008 to 011, get the user's approval of the spec and
plan, and settle that feature's open rows in `docs/plans/000-implementation-plan.md`.

| Older documents say | Use now |
|---|---|
| `spec-writer`, `agent-business-analyst` | `/write-spec` |
| `grill-me-skill` | `/grill-me` |
| `agent-ux-designer` | `/design-ui` |
| `agent-architect` | `/design-architecture` |
| `execution-plan-writer` | `/write-plan` |
| `agent-developer` | `/build-feature` |
| `regression-impact-analyzer` | `/check-readiness` |
| `code-reviewer` | `/review-build` |
| `platform-docs`, `agent-tech-writer` | `/update-docs` |
| `agent-project-manager` | `/close-feature`, or ask for a status report from `docs/ROADMAP.md` and the plans |
