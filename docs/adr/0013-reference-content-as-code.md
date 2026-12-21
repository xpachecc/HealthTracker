# ADR-0013 — Reference content as code; codes in the database
Status: Accepted · Date: 2026-10-24 · Related: D1, D9, D10, D12, DATA_MODEL §2

## Context
Diet stages (D1), symptom lists (D9), exercise presets (D12), procedures, preparations, and red-flag wording (D10)
are fixed, reviewed content. They may be reworded, corrected, or translated later. Storing labels in user records
would freeze wording and block localization.

## Decision
- Reference content lives in typed modules under `src/domain/reference/` and `src/domain/alerts/messages.ts`,
  versioned with the app, not in IndexedDB.
- The database stores only **stable codes** (`soft`, `lower_gi.bloating`, `walk`); labels/descriptions are resolved at
  render via per-feature `strings.ts` (English now) keyed by code.
- Rule/static Alerts store `messageKey` + `messageParams` and a rendered `message` snapshot (readable exports).
- Codes are a persistent contract: removing/renaming a code requires a migration; adding is free.
- The seed food catalog is the exception (user-editable data) and lives in `foods` with `seedKey` (ADR-0007).
- User-defined extensions (custom symptoms) live in tables and are referenced as `custom:<id>`.

## Consequences
- + Wording fixes and translations need no data migration; red-flag text stays reviewed in one file.
- + Localization later = swap `strings.ts` for a message catalog.
- − Exports from an older app contain only codes for reference data; CSV export adds labels at export time.

## Alternatives considered
- **Reference tables in IndexedDB** — needs seeding/migrations for every wording change.
- **Store labels in records** — simplest now, blocks i18n and corrections.
