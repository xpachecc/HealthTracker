---
name: review-build
description: Checks finished work against its approved spec and plan, using a separate read-only reviewer plus code and security reviews. Use after a feature is built and before release.
---

# Review build

The builder shouldn't be the only judge of the work, so a separate reviewer reads
it without this conversation.

1. Find the spec, the plan, and the branch the work started from.
2. Run `bash scripts/check.sh all`, which adds the browser tests, and keep the result. If it fails, stop and
   report it.
3. Save the changes for the reviewer, including uncommitted ones:
   `mkdir -p reviews && git diff $(git merge-base main HEAD) > reviews/NNN-<slug>.diff`
   Then run `git status --short`, and list any untracked files for the reviewer.
4. Start the `build-reviewer` agent. Give it only the paths to the spec, plan, and
   diff, any untracked files, and the check results. Don't tell it what you think
   of the work.
5. Run `/code-review` for bugs. Run `/security-review` if the change touches
   the API key, network access, the content security policy, or import and export. If one of them can't run, say so.
6. Check each finding against the code. Drop only those you can show are wrong,
   and say which you dropped and why.
7. Write `docs/reviews/NNN-<slug>-review.md`: verdict, acceptance criteria table, findings
   by severity, and what wasn't checked.
8. Don't fix anything during the review. Give the user the verdict and the
   critical findings first. Offer to fix them, then review again.

A feature passes when every acceptance criterion is met and no critical finding is
open.
