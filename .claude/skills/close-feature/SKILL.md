---
name: close-feature
description: Closes out a finished feature - captures deferred work in the backlog, checks documentation, and suggests improvements to the harness. Use after a feature is released or stopped.
---

# Close feature

1. Gather loose ends from the spec's "Out of scope" and "Open questions", changes
   to the plan, open review findings, and TODOs added in the code.
2. Add each one worth doing to `docs/ROADMAP.md`. Explain it well enough for someone to
   understand in six months. Use Small, Medium, or Large for size, and link its
   source. Don't add duplicates.
3. Show the user the new items, and ask what to drop.
4. Set the feature's status in `docs/ROADMAP.md`, and the status line in its spec
   and plan. Check that `docs/` matches what was built. If not, run `update-docs`.
5. If the spec named a measure of success, say when and how to check it.
6. Look for harness lessons: instructions the user corrected, steps skipped or
   repeated, and problems that a check should have caught. Add them to
   `harness-improvements.md` with the base version from `VERSION`, the file, the
   problem, and the exact new wording. Leave out client names and details. The
   user copies what they want into the base by hand. Never edit the base yourself.
7. Finish with one line each: what shipped, what was deferred, and what comes
   next.
