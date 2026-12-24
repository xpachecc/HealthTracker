---
name: check-readiness
description: Checks that a plan fully covers its spec and maps what existing features the change could break. Use before building a large or risky change.
---

# Check readiness

Report only. Don't change code, the spec, or the plan. The one file you may write
is the impact report described below.

## Does the plan match the spec?

1. Every requirement and acceptance criterion has a step and a test.
2. No step does something the spec doesn't ask for.
3. No blocking question is open, and both files are approved.
4. The order works: nothing depends on a later phase.
5. Anything that can't be undone is named, with a backup step before it.

## What could it break?

1. List the files, tables, and settings the plan changes.
2. Search the code for what uses each one, then one level further. Don't guess.
3. Rate each change:

| | Low | Medium | High |
|---|---|---|---|
| Use | New, nothing depends on it | One to three users | Four or more, or core code |
| Data | No change | New optional field | Changed or removed field, new limit, access rule |
| Access | None | New route, standard check | Login, sessions, or permission logic |
| Tests | Covered | Partly covered | None |

A change takes its highest rating.

4. For each medium or high item, name the test that would catch a break. If there
   isn't one, say so and suggest adding it to the plan.
5. Always check these, because one change here reaches many features:
   - `src/db/`: existing data, the upgrade from every earlier version, and queries
     that rely on an index
   - `src/domain/schemas/`: forms, import checks, and old exports
   - `src/domain/` dates, units, correlation, metrics, and goals: every count,
     report, and goal that uses them
   - Export and import: a round trip from every earlier `exportVersion`
   - Service worker: updating, working offline, and old versions still cached
   - `src/ui/`: every screen that uses the component

Save the result as `docs/reviews/NNN-<slug>-impact.md` when the change touches any
of these.

## Report

- **Verdict:** Ready, Ready with notes, or Not ready
- What the plan misses
- Table of medium and high risks: change, what depends on it, rating, test
- Checks to do by hand, most important first
- The one or two changes to the plan that would reduce the most risk
