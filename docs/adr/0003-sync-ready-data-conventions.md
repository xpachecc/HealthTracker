# ADR-0003 — Sync-ready data conventions
Status: Accepted · Date: 2026-10-24 · Related: ADR-0006, ADR-0008, DATA_MODEL §1

## Context
v1 is single-device (D5) and sync is not planned, but backup/restore, import "merge", and possible future
multi-device sync or caregiver access all need the same properties: stable identity, last-modified ordering,
tombstones, and a record of changes. Retrofitting these onto two years of data would require risky migrations.

## Decision
- **IDs**: UUID v4 (`crypto.randomUUID()`) for every user record; never auto-increment. Singletons use fixed ids
  (`"patient-profile"`, `"settings"`) so independent copies merge onto the same row.
- **Common fields**: `createdAt`, `updatedAt` (ISO UTC, ms), `tz`, `deletedAt?`, `schemaVersion` on every entity.
- **Soft delete**: `deletedAt`; reads exclude by default; undo restores; tombstones are kept indefinitely and exported.
  No cascading deletes — readers filter — **except owned dependents** (see amendment: Alerts). Hard delete only via
  "Delete all my data" (`db.delete()`).
- **Change log**: a `changes` table (`++seq, entity, entityId, op, at, deviceId`) appended in the **same transaction**
  as every write by the base repository. `deviceId` is generated once into `meta`.
- **Single write funnel**: services, import, and any future sync adapter write through `base-repository.ts`, the only
  code that stamps metadata and writes change rows (bulk paths may preserve imported timestamps).
- **Merge rule**: `domain/merge/lww.ts` — last-writer-wins by `updatedAt`, tie-break by `deviceId`; natural-key merge
  for `dailyHealth.localDate` and singletons. Used by import "merge" now and by sync later.
- **Derived values are computed, not stored** (meal counts, fluid totals), so merges cannot produce stale aggregates.

## Consequences
- + Lossless backup/restore and merge today; a `SyncAdapter` later needs no schema change.
- + Undo is trivial; history survives deletes for auditability.
- − Every query must remember to filter `deletedAt` (handled in repositories; tested).
- − The change log grows (~30k rows / 2 years, a few MB); compaction policy deferred to the sync ADR.
- − LWW at record granularity can drop a concurrent field edit; acceptable for one user, revisit if sync arrives.

## Alternatives considered
- **Hard deletes** — simpler but breaks undo, merge, and sync.
- **CRDTs / Automerge / Yjs** — strong multi-device semantics but heavy for a single-user journal.
- **Dexie Cloud** — managed sync, but a third-party backend contradicting the privacy rules.
- **Per-record revision counter** — redundant with `updatedAt` + change-log `seq` for this scale.

## Amendments
- 2026-10-24 (rev 2) — **Alerts are owned dependents.** Specs 004/005/006 and UX §6.9 expect an entry's alerts to
  disappear with it and return on Undo. Ruling: soft-deleting an entry soft-deletes its live Alerts (`relatedId` =
  entry id, or `relatedParentId` = meal id for item notes, including AI alerts) in the same transaction with the
  **identical `deletedAt`**; restoring the entry restores exactly the Alerts carrying that `deletedAt` (alerts deleted
  earlier for other reasons stay deleted). Each alert write gets its own change row, so merge/sync semantics are
  unchanged. Rationale: unread counts and the inbox need no join against related entries, and exports are consistent.
  No other reference is cascaded (reaction `mealIds`, goal `evidenceIds`, item `foodId` stay as written).
  Supersedes spec 000 OQ-000-1's proposal.
- 2026-10-24 (rev 2) — Import "merge" ties keep the local row; the `deviceId` tie-break applies to future sync only.
