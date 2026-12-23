---
name: update-docs
description: Finds and updates the documents affected by a code change, or writes a new technical document. Use after a feature changes behavior, or when asked for documentation, a diagram, or an explanation of how something works.
---

# Update docs

## After a change

1. Read the diff. Work out which documents it affects:

| Change | Check |
|---|---|
| New part, service, or main flow | `docs/platform/ARCHITECTURE.md` |
| Table, field, or index | `docs/platform/DATA_MODEL.md`, `docs/platform/SCHEMA_HISTORY.md`, `.claude/rules/data-model.md` |
| Export or import | `docs/platform/EXPORT_FORMAT.md` |
| Command, dependency, folder, or setting | `docs/platform/DEVELOPMENT.md` |
| New visual pattern | `docs/ux/000-app-ui.md` |
| Anything the user sees or does | `docs/USER_GUIDE.md` |
| Costly technical choice | A record in `docs/adr/` |

2. Tell the user which need changes. Then update only the affected sections.
3. If nothing needs changing, say so.

## A new document

1. Agree on the reader, what they need to do, and where it goes.
2. Read the code first. Trace the real path rather than guessing from names.
3. Lead with what the reader needs most. Use a Mermaid diagram when three or more
   parts interact, or when a flow branches.

## Always

- Describe what the code does today, not what it should do.
- Use real file, function, and setting names, and check that they exist.
- Write the user guide in plain, short steps, with the same words as the screen.
  Give no medical advice.
- Use made-up health data in every example.
- Keep the "Updated: YYYY-MM-DD (spec NNN)" line at the top current.
- Link to code rather than copying long blocks.
- Mark anything you couldn't confirm as "To verify".
- Leave out secrets and client details.
- Split a document that passes about 400 lines.
