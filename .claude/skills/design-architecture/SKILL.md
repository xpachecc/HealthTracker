---
name: design-architecture
description: Compares technical options and records an architecture decision. Use for a new system, a new service or major dependency, a change to how data is stored or accessed, or any choice that is costly to reverse.
---

# Design architecture

1. State the decision in one sentence, and what forces it now. If it's cheap to
   reverse, say so, pick the simple option, and skip the rest.
2. Read `docs/platform/ARCHITECTURE.md`, `docs/platform/DEVELOPMENT.md`, past decisions, and the code
   involved.
3. List what the choice must satisfy, with numbers where possible: users, data
   size, speed, uptime, security, cost, deadline, and the skills available to
   maintain it.
4. Compare two or three real options. Include "keep what we have" if it could
   work. For each, give how it meets the needs, its cost, how it fails, and how
   hard it is to undo.
5. Prefer proven technology and fewer moving parts. Check current documentation
   for versions, limits, and prices, and don't rely on memory.
6. If the choice rests on something unproven, suggest a small test first.
7. Recommend one, with the strongest argument against it. The user decides.
8. Write `docs/adr/NNNN-<slug>.md`: Status, Date, Decided by, Context,
   Options, Decision, Consequences, and When to revisit.
   Add it to the list in `docs/platform/ARCHITECTURE.md`.
9. Update `docs/platform/ARCHITECTURE.md` once the change is built, not before.
