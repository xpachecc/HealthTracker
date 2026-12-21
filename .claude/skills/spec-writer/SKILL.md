---
name: spec-writer
description: Write a feature specification for HealthTracker in docs/specs/NNN-<slug>.md from a request or business-analyst brief. Use when starting any new feature or significant change, or when asked to "spec", "write a spec", or "define requirements".
---
# Spec Writer

## Steps
1. Read `CLAUDE.md`, `.claude/rules/`, `docs/ROADMAP.md`, and existing specs to avoid overlap and pick the next number.
2. If a business-analyst brief exists, start from it; otherwise gather the essentials (ask at most 3 questions).
3. Write `docs/specs/NNN-<slug>.md` using the template below. Keep it concrete; every requirement must be testable.
4. Suggest running `grill-me-skill` next to stress-test it.

## Template
```markdown
# NNN — <Feature name>
Status: Draft | Reviewed | Approved | Implemented   ·   Milestone: Mx   ·   Updated: YYYY-MM-DD

## Problem
<Who, what pain, why now — 2–4 sentences.>

## Goals / Non-goals

## User stories & acceptance criteria
### S1 — As a …, I want …, so that …
- [ ] AC1: Given … When … Then …

## Data
Entities touched, new/changed fields (type, required, unit, validation), indexes needed,
export/import impact, migration needs.

## Behavior & rules
Business rules, calculations (with formulas), defaults, edge cases (empty, backdated, timezone, deleted, offline).

## UX notes
Link to `docs/ux/NNN-<slug>.md`, or key interaction constraints.

## Safety & privacy
Medical-advice risk, wording for observations/prompts, data exposure. Reference `health-data-privacy.md`.

## Technical Design
<Filled by agent-architect.>

## Test plan
Unit / integration / E2E cases mapped to ACs.

## Open questions
| # | Question | Owner | Resolution |
```

## Quality bar
- No vague words ("fast", "easy") without a number.
- Each AC maps to at least one test in the test plan.
- Goals features must name the metric function that evaluates them.
