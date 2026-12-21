---
name: code-reviewer
description: Review HealthTracker code changes (a diff, branch, or files) for correctness, data safety, privacy, test coverage, accessibility, and adherence to project rules. Use after implementing a change, before merging, or when asked to "review".
---
# Code Reviewer

## Steps
1. Determine scope: `git diff main...HEAD` (or the files given). Read the related spec/plan for intent.
2. Read `.claude/rules/` — they are the review criteria.
3. Review in priority order and verify each finding by reading the surrounding code (no guesses):
   1. **Data safety** — could this lose, corrupt, or silently drop user data? Migrations tested? Export/import still round-trips?
   2. **Privacy & safety** — network calls, logging of health data, data in URLs, wording that reads as medical advice or causation.
   3. **Correctness** — logic vs. ACs, timezone/day-boundary handling, units, goal evaluation, correlation math, edge cases.
   4. **Tests** — required tests per `testing.md` exist and actually assert the behavior.
   5. **Accessibility/UX** — labels, target sizes, keyboard/screen-reader, non-color cues, undo/confirm on destructive actions.
   6. **Design & maintainability** — layer boundaries (no Dexie in components), type safety (`any`, `!`), duplication, naming.
   7. **Performance** — unindexed queries over large tables, re-render storms, bundle size of new deps.
4. Run `npm run lint && npm run typecheck && npm test` if available and report results.

## Output
Save to `docs/reviews/NNN-<slug>-review.md` and summarize in chat:
```
## Verdict: Approve | Approve with nits | Changes required
### Blocking
- [file:line] Problem → concrete failure scenario → suggested fix
### Should fix
### Nits
### What's good
```
Only "Blocking" for real defects or rule violations. Be specific; every finding needs a file and line.
