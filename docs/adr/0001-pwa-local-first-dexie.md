# ADR-0001 — PWA with local-first IndexedDB via Dexie
Status: Accepted · Date: 2026-10-24 · Deciders: agent-architect, user (D5) · Related: ADR-0003, ADR-0011

## Context
One user, one phone (D5). Sensitive health data that must not leave the device except by explicit export
(privacy rules). Must work offline, install to the home screen, and log a meal in < 30 s. No budget or desire to run
a backend. Future possibilities include a native wrapper (Capacitor) and optional sync, but none are planned.

## Decision
- Build a static **PWA**: React 18 + TypeScript strict + Vite, `vite-plugin-pwa` for manifest and service worker.
- Store all data **locally in IndexedDB via Dexie 4**; read reactively with `useLiveQuery` (`dexie-react-hooks`).
- No backend, no analytics, no runtime CDN assets. Hosting is any static HTTPS host.
- Dexie is confined to `src/db/` and `src/repositories/dexie/`; everything else depends on repository interfaces.
- The Dexie v1 schema declares every **user-data** table known through v3 (empty until used) plus the core infra
  tables, and indexes only queried fields. Caches (e.g. `aiNoteCache`) are added in the Dexie version that ships with
  their feature.

## Consequences
- + Offline by default, private by construction, zero server cost, simple deployment.
- + Dexie gives versioned schemas, upgrade transactions, compound/multiEntry indexes and live queries.
- − Data lives on one device: loss/eviction risk → mitigated by `storage.persist()`, home-screen install, JSON
  export/import, and a visible "last export" indicator (ADR-0006, ADR-0011).
- − iOS PWA quirks (storage eviction for non-installed sites, limited background work) → no reliance on Background
  Sync or push.
- − A future SQLite/native store would need new repository implementations (contained by the boundary rule).

## Alternatives considered
- **Native app (React Native/Swift)** — better device integration, but app-store friction and a second skill set for
  a single user; Capacitor can wrap the PWA later if needed.
- **Raw IndexedDB / idb** — smaller, but we would re-implement versioning, live queries, and compound indexes.
- **localStorage** — 5 MB, synchronous, no indexes; unsuitable for two years of data.
- **SQLite WASM (OPFS)** — powerful SQL, but larger bundle, younger iOS support, and no live-query story.
- **Backend + cloud DB** — contradicts privacy rules and D5.

## Amendments
- 2026-10-24 (rev 2): `aiNoteCache` arrives in Dexie v2 with spec 011 (v3 release) — intentionally the first real
  migration, exercising snapshot + upgrade early. Resolves spec 000 OQ-000-7.
