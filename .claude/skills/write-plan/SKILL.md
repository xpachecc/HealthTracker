---
name: write-plan
description: Turns an approved spec into a phased build plan with tests, checks, and a way to undo each phase. Use after a spec is approved and before building.
---

# Write plan

1. Read the spec. If its status isn't Approved, say so and ask whether to
   continue with a draft.
2. Read the code that will change, and find what calls it. Don't plan from file
   names alone.
3. Write `docs/plans/NNN-<slug>-plan.md`, with the same number and slug as the spec, from
   [template.md](template.md).
4. Order the phases:
   - What others depend on comes first, usually schema and migration, then
     `domain/`, repositories, services, hooks and screens, then browser tests.
   - Each phase leaves the system working and can be checked alone.
   - Each phase includes its own tests. Never save testing for the last phase.
   - Tackle the riskiest unknown as early as you can.
   - Use seven phases at most. If you need more, suggest splitting the feature.
5. Write steps someone else could follow: one change each, numbered 1.1, 1.2,
   with file paths and an existing pattern to copy where there is one.
6. Make every check specific. "Returns 429 after 10 requests" is a check. "Works
   correctly" is not. Include things that must not happen.
7. Confirm that every acceptance criterion appears in the coverage table with a
   test.
8. Give the user the path, the number of phases, the main risks, and anything
   that can't be undone. Suggest `/check-readiness` for large or risky work.
9. When the user approves, fill in the status block. Then suggest
   `/build-feature`.
