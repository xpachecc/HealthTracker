---
name: write-spec
description: Writes a feature specification with scenarios and testable acceptance criteria. Use when the user wants to define what to build and why, before planning or coding a medium or large change.
---

# Write spec

A spec says what to build and why, not how.

1. Read `docs/platform/ARCHITECTURE.md`, related specs, and `docs/discovery/grill-notes.md`. Use the conversation so far.
2. Ask only for what you can't infer: the problem, who has it, the result wanted,
   limits, and what is out of scope. If a lot is unclear, use `grill-me`.
3. Write `docs/specs/NNN-<slug>.md` from [template.md](template.md). NNN is the next
   free number, and the slug is a short lowercase name with hyphens.
4. Check it before showing it:
   - Every requirement supports the stated outcome.
   - Every acceptance criterion can be observed and either passes or fails.
   - Scenarios cover success, a variation, and a failure.
   - It covers no data yet, partial, backdated, edited, and deleted entries, and
     working offline.
   - It meets `.claude/rules/health-data-privacy.md`. No text reads as medical
     advice, and patterns are worded as observations.
   - Every user action has a visible success and failure result.
   - Nothing contradicts anything else, and no code or design decisions slipped
     in.
5. Give the user the path, a three-line summary, the assumptions you made, and
   the open questions. Don't paste the whole spec.
6. When the user approves, fill in the status block with their name and the date.
   Then suggest `/write-plan`, or `/design-architecture` first if a costly
   technical choice is open.

If an approved spec changes later, set it back to Draft, add a line to its change
log, and ask for approval again.
