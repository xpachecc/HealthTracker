---
name: fix-bug
description: Fixes a bug by reproducing it, finding the root cause, and adding a test that keeps it from returning. Use for errors, broken behavior, failing tests, or regressions.
---

# Fix bug

1. **Pin it down.** What happens, what should happen, where, since when, and for
   whom? Read the error, the logs, and recent changes before asking the user.
   - If it is live and hurting users now, first consider undoing the last release
     (see `/release`). Then find the cause.
   - If it could expose data or access, tell the user right away and treat it as
     large.
2. **Reproduce it** with a failing test. If you can't, say so, add the logging
   that would show the cause, and don't guess at a fix.
3. **Find the cause.** Form one explanation, find evidence that would prove it
   wrong, and look. Keep asking why until you reach something worth changing.
4. **Look for the same mistake** elsewhere in the code.
5. **Fix the cause** with the smallest change that does it. Don't hide the
   symptom, and don't tidy unrelated code. If the fix needs a new design or
   touches stored data, stop and suggest `/write-spec`.
6. **Prove it.** The new test passes, and so does `bash scripts/check.sh full`.
   Then run `/code-review`.
7. **Report** the cause in one or two plain sentences, the fix, the test, what
   else could be affected, and whether any bad data needs correcting.
