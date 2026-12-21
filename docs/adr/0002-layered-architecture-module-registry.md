# ADR-0002 — Layered architecture and module registry
Status: Accepted · Date: 2026-10-24 · Related: ADR-0004, ADR-0005, ADR-0010, ARCHITECTURE §3–5

## Context
Features arrive over three releases (v1 log, v2 exercise/goals, v3 reports/AI) and some modules apply only to some
patients (ostomy vs bowel tracking, D6). Future modules (medications, reminders, imports) are plausible. Domain logic
(goal evaluation, correlation, stage rules) must be pure and unit-testable, and UI must never touch Dexie.

## Decision
1. **Layers** (dependencies point downward only):
   `app` (composition root) → `features` (UI slices) → `application` (use cases, events, pipelines) →
   `domain` (pure) ; `application` → `repositories` (interfaces + Dexie impl) → `db`. `infra` implements
   `application/ports`. `ui` is presentational only. Rules are in ARCHITECTURE §3.1 and enforced with ESLint
   `import/no-restricted-paths`.
2. **Read/write split**: features read through repository query methods inside `useLiveQuery`; all writes go through
   application services.
3. **Module registry**: each module is a `ModuleDefinition` (id, required, releaseFlag, `defaultEnabled(profile)`,
   dependsOn, and optional contributions: routes, nav, check-in sections, metric ids, event handlers, export tables).
   Contributions are assembled only in `app/modules.ts`.
4. **Two gates**: build-time release flag (`VITE_FLAG_*`) for unreleased code; runtime enablement =
   `settings.modules[id] ?? defaultEnabled(profile)` for optional modules.
5. **Disabling a module never deletes data** and never removes it from export; it hides UI, stops handlers, hides
   metrics, and pauses dependent goals.

## Consequences
- + New modules are additive: register a definition; nav, check-in, goal builder, and settings render from the registry.
- + Domain logic is testable without a DOM or database; the same functions can move to a Web Worker.
- + Unreleased v2/v3 work can merge behind flags without long-lived branches.
- − More folders and an indirection layer than a tiny app strictly needs; kept small (hand-written registry and bus,
  no DI container).
- − Developers must respect boundaries; lint makes violations blocking.

## Alternatives considered
- **Feature folders with per-feature repos and logic inside hooks** (original coding-standards layout) — simpler at
  first, but cross-feature logic (goals reading meals, exercise, reactions) would leak between features.
- **Redux/Zustand store as the core** — duplicates Dexie as a second source of truth.
- **Plugin system with dynamic loading** — unnecessary; static registration with lazy routes is enough.
- **Feature flags via a remote service** — violates no-network rule.

## Amendments
- 2026-10-24 (rev 2) — UI contribution types extended with `addSheetTiles`, `moreRows`, `progressSegments`,
  `todayContributions` (spec 001 OQ-001-4). `ai-notes` enablement is `settings.ai.enabled` rather than a
  `settings.modules` override (spec 011 OQ-3). Ostomy/bowel defaults per spec 002.
