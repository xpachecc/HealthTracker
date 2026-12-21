# ADR-0006 — Export/import format and versioning
Status: Accepted · Date: 2026-10-24 · Related: D5, D14, ADR-0003, ARCHITECTURE §11.4

## Context
Export is the user's only backup and the way data reaches the care team (D5, D14). Import must restore everything
(round-trip safe) and must accept every export ever produced, even after schema changes.

## Decision
- **JSON envelope**: `{ format: 'healthtracker-export', exportVersion, appVersion, dbVersion, exportedAt, exportedTz,
  includesDeleted: true, tables: { ...all user tables } }`. Soft-deleted rows are included.
- Excluded forever: `changes`, `meta`, `drafts`, `secrets`, `backups`, caches.
- `exportVersion` is independent of the Dexie version; it increments only when the exported shape changes.
- **Import pipeline**: detect version → pure upgrade chain `importers/vN→vN+1` to current → recompute derived fields →
  Zod-validate every record (all-or-nothing) → preview counts and errors → **replace** (snapshot to `backups` first,
  single transaction) or **merge** (by id, LWW, `domain/merge/lww.ts`) → `import.completed` event.
- A newer-than-supported `exportVersion` is refused with "update the app first".
- **CSV**: export-only, one file per table, deleted rows excluded, codes plus labels, meals flattened per item, zipped
  (dependency decision in spec 007).
- Golden export fixtures per version are kept forever and tested on every build.

## Consequences
- + Lossless restore, device migration, and a merge primitive that sync can reuse.
- + Readable files for the care team (CSV) and for the user (pretty JSON).
- − Upgrade chain grows with each version; mitigated by small pure steps and golden tests.
- − Export files contain sensitive data in plain text; the UI warns before sharing. Encrypted export is a future ADR.

## Alternatives considered
- **Raw IndexedDB dump** — tied to internal schema; not human-readable.
- **CSV as restore format** — loses nesting (meal items, goal rules) and types.
- **Excluding deleted rows** — breaks merge and undo semantics.

## Amendments
- 2026-10-24 (rev 2) — Validation is **strict** (unknown fields are errors) so nothing is silently dropped; newer
  shapes are handled only by importer steps. CSV zip uses `fflate`, lazily imported (spec 007). `meta.lastExportAt`
  means last successful JSON export.
