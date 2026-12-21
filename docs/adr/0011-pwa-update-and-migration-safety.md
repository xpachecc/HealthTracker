# ADR-0011 — PWA update strategy and migration safety
Status: Accepted · Date: 2026-10-24 · Related: ADR-0001, ADR-0006, ARCHITECTURE §11.3, §13

## Context
A service-worker update can bring a new Dexie schema version. Data loss is the worst failure. The user may be
mid-entry when an update is available, and an old tab may hold the database open.

## Decision
- `vite-plugin-pwa` with `registerType: 'prompt'`: new SW waits; a non-modal "Update available" banner lets the user
  apply it; never auto-reload during a form (drafts are autosaved anyway).
- Precache the app shell only; never cache data or API responses.
- Before opening a DB older than the code's version, write a JSON **snapshot** (export envelope) to `backups`
  (≤ 2 kept) using a version-less Dexie open.
- Upgrades run in Dexie's single upgrade transaction; each sets row `schemaVersion`. On failure, show a recovery screen
  offering raw export; never delete or retry destructively.
- `db.on('versionchange')`: close and prompt reload in stale tabs.
- Request `navigator.storage.persist()` after onboarding; show status and "last export" age in Settings.
- Every version has fixture-based migration tests and a `SCHEMA_HISTORY.md` entry.

## Consequences
- + Updates are user-controlled and recoverable; a bad migration cannot silently destroy data.
- − Snapshot doubles storage briefly (MBs; acceptable). Users may defer updates; old versions keep working offline.

## Alternatives considered
- **autoUpdate / skipWaiting immediately** — can reload mid-entry and race migrations across tabs.
- **No snapshot, rely on user exports** — users rarely export; unacceptable given the non-negotiable.
