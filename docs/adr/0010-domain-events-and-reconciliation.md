# ADR-0010 — In-process domain events plus reconciliation
Status: Accepted · Date: 2026-10-24 · Related: ADR-0002, ADR-0004, ADR-0005, ARCHITECTURE §7

## Context
Saving an entry should trigger goal re-evaluation, AI note refinement (v3), and time-based red-flag checks without
coupling the meal feature to goals or AI. A PWA can be closed at any moment, so in-memory handlers may not run.

## Decision
- A tiny typed `EventBus<DomainEvent>` in `application/events/` (no dependency). Events carry ids, types, and
  `localDate` only — no health payload.
- Services emit **after** the transaction commits. Handlers are registered per module (only enabled modules) and must
  be idempotent; errors are caught and logged locally without health data.
- Results the user must see immediately (rule stage note, red-flag prompt) are computed synchronously in the use case.
- `application/reconcile.ts` provides durability: on `app.started`, `day.rolledOver` (visibilitychange + date
  check), and `network.online`, it re-evaluates active goals, runs time-based red flags, and processes pending AI
  refinements. Persistent state (goal status, `refinementStatus`) is the queue — no separate outbox table.
- UI does not subscribe to events; it reads Dexie via `useLiveQuery`.

## Consequences
- + Features stay decoupled; new modules subscribe without editing producers.
- + Lost events are harmless; reconcile converges state.
- − Goal status can lag by one debounce interval (≈ 500 ms) after a save.
- − Two mechanisms (events + reconcile) must stay consistent; both call the same application functions.

## Alternatives considered
- **Direct calls from services** (meal service calls goal runner) — couples features, breaks module toggling.
- **Dexie hooks / table observers as triggers** — fire inside transactions and on bulk import; harder to reason about.
- **Persistent outbox table** — unnecessary while derived state can be recomputed.

## Amendments
- 2026-10-24 (rev 2) — Added `exercise.restored` (undo must re-trigger goal evaluation like meals/reactions) and
  `app.resumed` (visibilitychange → visible, throttled to once per 15 min) which runs reconcile, so reintroduction
  windows that close while the app is backgrounded are noticed (spec 009 OQ-6).
