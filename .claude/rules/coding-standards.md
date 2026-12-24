# Coding Standards

## TypeScript
- `strict: true`, no `any` (use `unknown` + narrowing). No non-null `!` without a comment explaining why.
- Entity types are inferred from Zod schemas (`type Meal = z.infer<typeof MealSchema>`); don't duplicate them.
- Prefer pure functions for domain logic (goal evaluation, correlation, unit conversion) so they are easy to test.

## Project layout (see `docs/platform/ARCHITECTURE.md` §3–4, ADR-0002)
```
src/
  app/            # composition root: providers, router, services wiring, module registry assembly, PWA registration
  features/       # UI slices: onboarding, profile, diet-stages, meals, foods, reactions, daily-health, ostomy,
                  #   exercise, goals, reports, alerts, ai-notes, settings, data-transfer
                  #   each: index.ts (public surface), components/, hooks/, strings.ts, tests
  application/    # use-case services, events, alert pipeline, goal runner, report builder, import/export,
                  #   reconcile, ports/ (interfaces for clock, ids, AI client, secret store, file sink)
  domain/         # PURE: schemas/ (Zod entity schemas), reference/, dates/, units/, aggregates/, metrics/,
                  #   goals/, correlation/, alerts/ (rules + reviewed messages), merge/, diet/
  repositories/   # interfaces (types.ts) + dexie/ implementations; base repository stamps metadata + change log
  db/             # Dexie class, versions/vN.ts (stores + upgrade), snapshot, recovery
  infra/          # browser adapters implementing application ports (AI client, secret store, file save, storage.persist)
  ui/             # shared presentational components (no data access)
  test/           # fixtures/, factories/, generators/, utils/
```
- Layer rules (enforced by ESLint `import/no-restricted-paths`): `domain/` imports only `zod`/`date-fns`; never React,
  Dexie, `fetch`, `window`, or `Date.now()` (use the injected `Clock`). Only `db/` and `repositories/dexie/` import Dexie.
  `application/` never imports `features/`, `db/`, or `infra/` directly (use ports). `ui/` has no data access.
- Features don't import each other's internals — only another feature's `index.ts`. Share logic via `domain/` or
  `application/`.
- **Reads**: feature hooks call repository query methods inside `useLiveQuery`. **Writes**: always through an
  application service (validate → one transaction → change log → emit event after commit). Never raw Dexie in features.
- Entity Zod schemas live in `src/domain/schemas/` (one file per entity); feature forms reuse or `.pick()` them.
- Optional modules register a `ModuleDefinition` (assembled in `app/modules.ts`); nav, check-in sections, goal
  metrics, and event handlers come from the registry — don't hard-code module checks in screens.
- Store codes, not labels; user-facing strings live in the feature's `strings.ts` (localization-ready, ADR-0013).

## React
- Function components + hooks. Components under ~150 lines; extract when larger.
- Forms: controlled inputs, validated with the same Zod schema used for storage.
- No business logic in JSX; compute in hooks or `domain/`.

## Naming
- Files: `kebab-case.ts`; components `PascalCase.tsx`; hooks `useThing.ts`; tests `*.test.ts(x)` beside the code.
- Use domain words from `data-model.md` consistently (Meal, MealItem, Reaction, DailyHealth, ExerciseSession, Goal).

## Dates & units
- Store timestamps as ISO 8601 UTC strings plus the user's IANA timezone at entry time; group "days" by the stored,
  derived `localDate` (ADR-0008). Date-only fields are `YYYY-MM-DD` strings. Use `date-fns` v4 + `@date-fns/tz`.
- Store quantities with an explicit unit; convert only in `domain/units/convert.ts`.
- Derived values (meal counts, fluid/protein totals, day-since-surgery) are computed, never stored.

## Dependencies
- Add a dependency only if it saves meaningful work; note why in the PR. Prefer small, maintained, offline-capable libraries.

## General
- Prefer the simplest solution that meets the spec, and look for existing code first. Wait for a third case before
  building a shared abstraction.
- Handle errors on purpose: a clear, calm message for the user, and no silent failures. Never put health data in it.
- Every action a user takes shows whether it worked.
- No fake data or stubs in production code. No debug output, commented-out code, or unexplained TODOs.
- When fixing something, replace the old way. Don't leave two versions. Comments explain why, not what.
