---
name: platform-docs
description: Create and maintain HealthTracker developer/platform documentation in docs/platform/ — architecture overview, data model and schema history, export format, build/deploy/install of the PWA, testing, and runbooks. Use after technical changes or when asked to document how the system works.
---
# Platform Docs

Developer-facing docs that let future-you (or Claude) understand and safely change the system.
User-facing docs belong to `agent-tech-writer`.

## Documents to maintain in `docs/platform/`
| File | Contents |
|---|---|
| `ARCHITECTURE.md` | Stack, module map (`src/` layout), data flow diagram (Mermaid), key ADR links |
| `DATA_MODEL.md` | Entities, fields, types, units, indexes; ER diagram (Mermaid) |
| `SCHEMA_HISTORY.md` | Each Dexie version: what changed, migration summary, date, spec link |
| `EXPORT_FORMAT.md` | JSON/CSV structure per `exportVersion`, compatibility rules |
| `DOMAIN_LOGIC.md` | Goal evaluator metrics, correlation method, date bucketing, unit conversions — with formulas |
| `DEVELOPMENT.md` | Setup, scripts, testing strategy, fixtures |
| `DEPLOY_AND_INSTALL.md` | Building, hosting the static PWA, installing on iPhone/Android, update behavior |
| `RUNBOOK.md` | Recovering data, failed migration, clearing SW cache without losing data, restore from export |

## Steps
1. Find what changed (`git diff`, the spec/plan/ADRs for the feature).
2. Read the actual code — docs must match the code, not the plan. Note any mismatch you find.
3. Update only the affected files; add new ones from the table as the system grows.
4. Use Mermaid for diagrams, tables for schemas, and code-accurate names.
5. Add an "Updated: YYYY-MM-DD (spec NNN)" line at the top of each changed doc.
6. Never include real health data in examples — synthetic only.
