---
name: build-feature
description: Builds an approved plan step by step, with tests and checks at each phase. Use when a spec and plan are approved, or to continue a partly built plan.
---

# Build feature

The spec decides what. The plan decides how and in what order.

## Before you start

1. Read the spec, the plan, and `docs/platform/DEVELOPMENT.md`. If either file isn't approved,
   ask before going on.
2. Check that you're on a feature branch and that there is no unrelated
   uncommitted work. Run `bash scripts/check.sh full` so you know what failed
   before you began.
3. To continue earlier work, trust the code over the checkboxes. Confirm that the
   last checked step is really done.

## For each step

1. Make only that change, following existing patterns.
2. Write its test in the same step. Where practical, see it fail first.
3. Run the related tests and `bash scripts/check.sh quick`.
4. Check the box in the plan only when it passes.

## After each phase

1. Run every check in the phase and `bash scripts/check.sh full`.
2. Commit with a message that says what changed and why.
3. Tell the user in a few lines what now works, what you ran, and the result.
   Then go on. You don't need approval between phases.

## When you're blocked

Stop if the spec and plan disagree, a check fails and the fix isn't obvious, a
step has two readings, or something is missing. After two failed attempts at the
same problem, stop guessing and explain what you know. Offer:

- **Absorb:** adjust the plan and carry on. List the changed steps.
- **Defer:** move part of it to `docs/ROADMAP.md`, and say what can still ship.
- **Rethink:** change the spec, and get it approved again.

Recommend one. Record the choice under "Changes to this plan". You can fix small
errors in the plan yourself, such as a wrong file path, if you note them there.

## When you finish

Every box is checked, and `bash scripts/check.sh full` passes. Use `/verify` to
see it work in the running app if you can. Report the files changed, the results,
anything not checked, and anything that differs from the plan. Then suggest
`/review-build`.
