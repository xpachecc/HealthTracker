---
name: execution-plan-writer
description: Turn an approved HealthTracker spec (with technical design) into an ordered, checkable implementation plan at docs/plans/NNN-<slug>-plan.md. Use before development starts or when asked to "plan the implementation" or "break this into tasks".
---
# Execution Plan Writer

## Preconditions
The spec exists, open questions that block design are resolved, and a Technical Design section is present.
If not, say what's missing and suggest `grill-me-skill` or `agent-architect`.

## Steps
1. Read the spec, UX doc, relevant ADRs, `.claude/rules/`, and the current code structure.
2. Slice the work vertically where possible; each task leaves the app building and tests green.
3. Order: schema/migration → domain logic → repository → hooks → UI → E2E → docs.
4. For each task specify files, the change, tests to write, and which ACs it satisfies.
5. Save `docs/plans/NNN-<slug>-plan.md` with the template below.

## Template
```markdown
# Plan — NNN <Feature>
Spec: docs/specs/NNN-<slug>.md · Branch: feat/NNN-<slug> · Estimate: <sessions>

## Approach
<3–5 sentences.>

## Tasks
- [ ] T1 — <title>
  - Files: `src/db/schema.ts`, `src/db/migrations/v3.ts`
  - Do: …
  - Tests: … (unit/integration/E2E)
  - Satisfies: AC1, AC3
- [ ] T2 — …

## Risks & mitigations
## Rollback / data safety
How existing user data stays safe if this ships with a bug (migration reversibility, export first).
## Verification
Commands to run and manual checks on a phone (installed PWA, offline).
## Done checklist
Definition of Done from `.claude/rules/workflow.md`.
```

Keep tasks small (≈ 30–90 min each). Flag anything that touches `src/db` or export format as high-risk.
