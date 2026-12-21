---
name: regression-impact-analyzer
description: Analyze what a HealthTracker code change could break — trace dependents of changed modules, schema/export impact, affected features, and the tests to run or add. Use for changes touching src/db, src/domain, shared src/ui, the service worker, or export/import, or when asked "what could this break".
---
# Regression Impact Analyzer

## Steps
1. **Collect the change**: `git diff --name-only main...HEAD` and the diff itself.
2. **Trace dependents**: for each changed exported symbol, grep for importers (direct and transitive, two levels).
   Build a map: changed module → dependent modules → features (meals, reactions, daily-health, exercise, goals, reports).
3. **Check high-risk surfaces**:
   - DB schema / Dexie version / indexes → existing data, migrations, queries relying on indexes.
   - Zod schemas → forms, import validation, old exports.
   - Domain functions (dates, units, goal evaluator, correlation) → every report, goal status, and chart using them.
   - Export/import → round-trip with each prior `exportVersion`.
   - Service worker / manifest → update flow, offline behavior, cached stale bundles.
   - Shared UI components → every screen using them; a11y regressions.
4. **Assess**: for each affected area rate risk (High/Med/Low) with the concrete way it could fail.
5. **Test gap check**: list existing tests covering each area; identify missing ones.
6. **Run** the relevant tests if possible and report results.

## Output
Save to `docs/reviews/NNN-<slug>-impact.md`:
```
## Change summary
## Impact map
| Changed | Dependents | Feature | Risk | Failure mode | Covered by test? |
## Data impact
Existing user data affected? Migration needed? Export format changed?
## Required before merge
- Tests to add …  - Manual checks on device …
## Recommended regression run
Commands + E2E scenarios.
```
