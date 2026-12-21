# Plan — 011 AI-refined stage-check notes
Spec: docs/specs/011-ai-stage-notes.md · Branch: feat/011-ai-stage-notes · Release: v3 · Estimate: 7 sessions · Status: Not started
Depends on: v1 plans 001 (Dexie v1, `db/snapshot.ts`, `db/recovery.ts`, migration log, CSP + E2E network guard, registry/flags, reconcile), 002 (profile allergies/intolerances), 003 (stage reference content, `stageAt`), 004 (rules stage provider, rule alerts, `refinementStatus`, alert cascade on item edit), 007 (export/CSV, Delete all). Independent of 008–010; ships in v3 alongside 010.

## Approach
Start with the riskiest part in isolation: Dexie v2 adds the `aiNoteCache` store (no row transforms), proven by fixture v1 → v2, full-chain and failure-injection tests and an upgrade rehearsal, before any AI code lands. Then the pure privacy core: `StageCheckInput` (`.strict()` allowlist and single builder), the reviewed prompt, the output guard and rate-limit math. Infra and services follow: WebCrypto secret store, the Anthropic client behind the `AiStageNoteClient` port, cache/alert repositories, AI settings service, availability, and the post-save refinement handler with retries, cooldowns and idempotency, wired to `meal.saved` and reconcile. UI comes after: `/more/ai` with consent and Advanced, plus "Refined with AI" display and "Refine this note". A dedicated privacy suite and a mocked-Anthropic E2E close it out. The save path never touches the network.

## Progress
| Phase | Tasks | Done |
|---|---|---|
| A — Dexie v2 migration and schema additions (high risk) | 3 | 0 |
| B — Domain: allowlist, prompt, guard, rate limits | 4 | 0 |
| C — Infra, repositories, services, pipeline | 7 | 0 |
| D — UI: AI settings, consent, note display | 4 | 0 |
| E — Privacy suite, E2E, upgrade rehearsal, docs | 4 | 0 |

## Phase A — Dexie v2 migration and schema additions (high risk)
Goal: the first real Dexie migration ships safely and additive schema fields validate · Exit criteria: migration tests (fixture v1 → v2, full chain, failure leaves v1 intact, snapshot written) green; golden export `v1.json` imports unchanged; `SCHEMA_HISTORY.md` entry written.
- [ ] 011-A1 — `db/versions/v2.ts` adds `aiNoteCache`
  - Files: `src/db/versions/v2.ts`, `src/db/database.ts`, `docs/platform/SCHEMA_HISTORY.md`
  - Do: `stores = { ...v1, aiNoteCache: 'key, createdAt' }`; upgrade function present but transforms no rows (user-table `schemaVersion` untouched); register v2 unconditionally (schema is not flag-gated); pre-upgrade snapshot via existing `db/snapshot.ts` (reason `pre_migration`, `fromDbVersion: 1`, ring of 2); `meta.migrationLog` entry; SCHEMA_HISTORY v2 entry.
  - Tests: covered in 011-A2.
  - Satisfies: Data §Migration (supports AC5.7)
- [ ] 011-A2 — Migration test suite
  - Files: `src/db/versions/v2.test.ts`, `src/test/fixtures/db/v1.json` (synthetic, every v1 table populated incl. alerts with each `refinementStatus`, `secrets`, `drafts`, `meta`, tombstones), `src/db/chain.test.ts`
  - Do: load fixture at v1 in fake-indexeddb → open at v2 → assert every table's rows deep-equal and counts unchanged, `aiNoteCache` exists and is empty, `backups` has a `pre_migration` snapshot equal to the v1 data, `migrationLog` ok; fresh install opens directly at v2; full chain v1 → latest; failure injection (upgrade throws) → DB remains v1 with data intact and recovery path reachable; stale-tab `versionchange` closes and prompts reload.
  - Tests: migration (fake-indexeddb).
  - Satisfies: Data §Migration (supports AC2.5, AC5.7)
- [ ] 011-A3 — Additive schema fields and alerts CSV
  - Files: `src/domain/schemas/settings.ts`, `src/domain/schemas/alert.ts`, `src/domain/schemas/meta.ts`, `src/domain/schemas/ai-note-cache.ts`, `src/application/transfer/csv/alerts.ts`, tests beside
  - Do: verify/add `Settings.ai.consentVersion` (int ≥ 1, optional), `Alert.aiModel` (≤ 80, only when `source='ai'`), `ruleId 'stage.ai_refined'`, invariant AI alert ⇒ `supersedesId` + `aiModel`; `meta.aiStatus {keyState, lastCheckedAt?, cooldownUntil?}` and `meta.aiUsage {hourStarts[], day, dayCount}`; cache row schema; `alerts.csv` adds `ai_model` and `source_label` ("Refined with AI"). If fields were not in the v1 baseline, add an importer no-op step and golden test (no `exportVersion` bump).
  - Tests: unit — field bounds, AI-alert invariant; integration — v1 golden export still imports; CSV columns.
  - Satisfies: AC3.2, Data §Export/import

## Phase B — Domain: allowlist, prompt, guard, rate limits
Goal: the privacy boundary and all AI rules are pure, typed and tested · Exit criteria: unit tests green; `@ts-expect-error` compile tests pass in `npm run typecheck`; domain imports only `zod`/`date-fns`.
- [ ] 011-B1 — `StageCheckInput` allowlist and builder
  - Files: `src/domain/alerts/stage-check-input.ts`, `src/domain/alerts/stage-check-input.test.ts`, `src/domain/alerts/stage-check-input.typecheck.ts`
  - Do: `StageCheckInputSchema.strict()` (`foodName` ≤ 120, `preparation` code, `stageCode`, `constraints?` each ≤ 60, ≤ 20, sorted); `buildStageCheckInput(item, stageCode, profile, settings)` — `foodName` from `MealItem.foodName`, `other` sent as `other` (never `preparationOther`), `stageCode` from the rule alert, constraints = allergies ∪ intolerances only when `sendConstraints`; `canonicalKey(input, model)` returns a canonical string (hashing in infra — see Risks).
  - Tests: unit — fixture meal rich in brand, notes, quantities, dates, preparationOther, profile surgery/care team: output keys/values exactly allowlisted; constraints only when opted in; extra keys rejected; typecheck test passing `MealItem`/`Meal` to the client fails.
  - Satisfies: AC1.3, AC4.1, AC5.7
- [ ] 011-B2 — Reviewed prompt template
  - Files: `src/domain/alerts/ai-prompt.ts`, `src/domain/alerts/ai-prompt.test.ts`
  - Do: `SYSTEM_PROMPT` verbatim from spec, `PROMPT_VERSION = 1`, `renderUserPrompt(input)` (Food / Preparation label / Diet stage name — description / constraints line only when present), labels from reference content (ADR-0013); request constants `max_tokens 200`, `temperature 0.2`.
  - Tests: unit — snapshot of system prompt; user prompt with and without constraints; only input fields + reference labels appear.
  - Satisfies: AC4.2
- [ ] 011-B3 — Output guard
  - Files: `src/domain/alerts/ai-guard.ts`, `src/domain/alerts/ai-guard.test.ts`
  - Do: `parseAndGuard(raw)` — JSON `{assessment: typical|not_typical|unsure, note}` with no extra keys; note trimmed 1–300 chars, ≤ 3 sentences, no URL/`@`/markdown/HTML, no digits outside the stage name, banned-pattern regex from spec; returns accepted note or failure reason.
  - Tests: unit — valid accepted (each assessment); each banned word, URL, markdown, HTML, digits, length, sentence count, invalid JSON, extra keys rejected.
  - Satisfies: AC6.1
- [ ] 011-B4 — Rate limits, cooldown, backoff
  - Files: `src/domain/alerts/rate-limit.ts`, `src/domain/alerts/rate-limit.test.ts`
  - Do: `canSend(usage, status, now, tz)` — ≥ 1 s spacing, ≤ 30 per rolling hour, ≤ 200 per local day, not in `cooldownUntil`; `recordSend`; `cooldownFrom429(retryAfterS, now)` (default 60 s, max 15 min); `nextRetryAt(attempts)` 30 s then 2 min for 5xx.
  - Tests: unit — hour window rolling; day reset at local midnight (DST zone); spacing; cooldown cap; backoff schedule.
  - Satisfies: AC5.4, AC5.6

## Phase C — Infra, repositories, services, pipeline
Goal: refinement works end to end against a stub client, never on the save path · Exit criteria: service tests (fake-indexeddb, fixed clock, stub `AiStageNoteClient`, fetch spy) green; no request in any unavailable state.
- [ ] 011-C1 — WebCrypto secret store
  - Files: `src/application/ports/secret-store.ts`, `src/infra/secret-store.ts`, `src/infra/secret-store.test.ts`
  - Do: `SecretStore` (`setApiKey`, `getApiKey`, `hasApiKey`, `maskedApiKey` → "sk-ant-…<last 4>", `removeApiKey`); AES-GCM with non-extractable wrap key in `secrets['wrap_key']`, ciphertext + iv in `secrets['anthropic_api_key']`; no change-log rows, no logging.
  - Tests: integration — round-trip; raw `secrets` row ≠ key bytes; masked format; remove deletes row; no `changes` rows written.
  - Satisfies: AC2.1, AC2.3, AC2.4
- [ ] 011-C2 — Anthropic client
  - Files: `src/application/ports/ai-stage-note-client.ts`, `src/infra/anthropic-client.ts`, `src/infra/anthropic-client.test.ts`
  - Do: `refine(input, {model, signal})` builds body only from `StageCheckInput` via `renderUserPrompt` (keys `model, max_tokens, temperature, system, messages`); `test()` fixed body (`max_tokens 5`, "Reply with the word OK."); exact headers, `credentials:'omit'`, `cache:'no-store'`, `referrerPolicy:'no-referrer'`, URL `https://api.anthropic.com/v1/messages`; 8 s `AbortController`; map results to `offline|timeout|auth|rate_limited(retryAfterS)|bad_request|server`; `DEFAULT_AI_MODEL` constant; never log bodies or put codes/health data in errors.
  - Tests: unit (fetch stub) — body keys/values exact; headers/options/URL exact; timeout via fake timers; each status mapping (401/403/400/404/429 with retry-after/5xx/529/network); console spy silent.
  - Satisfies: AC2.2, AC4.2, AC4.3, AC5.2, AC5.8, AC7.1
- [ ] 011-C3 — Cache and alert repositories, AI meta accessors
  - Files: `src/repositories/dexie/ai-note-cache-repo.ts`, `src/repositories/dexie/alerts-repo.ts`, `src/repositories/dexie/meta-repo.ts`, tests beside
  - Do: `AiNoteCacheRepository` (`get(key)` respecting 30-day TTL, `put` with eviction to ≤ 500 oldest-first, `clear`), SHA-256 of `canonicalKey` via WebCrypto in the repository/infra layer; `AlertsRepository.listByRefinementStatus('pending')` on index; typed `aiStatus`/`aiUsage` get/set.
  - Tests: integration — TTL expiry; eviction at 501; clear; pending query ordering by `createdAt`.
  - Satisfies: AC5.7, AC2.3
- [ ] 011-C4 — `AiSettingsService`
  - Files: `src/application/services/ai-settings-service.ts`, `src/application/services/ai-settings-service.test.ts`
  - Do: `saveKey` (trim, regex `^sk-ant-[A-Za-z0-9_-]{20,200}$`, store, reset `keyState` to `untested`), `testKey` (one test request; sets `keyState`, `lastCheckedAt`; counts toward rate limits; result kind for UI), `removeKey` (delete secret, `ai.enabled=false`, clear cache, pending rule alerts → `skipped`, abort in-flight), `acceptConsent` (`enabled=true`, `consentAcceptedAt`, `consentVersion=1`), `setEnabled`, `setSendConstraints`, `setModelOverride` (regex `^claude-[a-z0-9.-]{3,60}$`) / reset.
  - Tests: service — invalid key stores nothing; test result mapping; remove key effects (incl. pending → skipped, no further requests); consent fields; override validation.
  - Satisfies: AC1.2, AC1.3, AC2.1, AC2.2, AC2.3, AC5.3, AC7.1
- [ ] 011-C5 — Availability and `refinementStatus` at rule-alert creation
  - Files: `src/application/alerts/providers/ai-stage-check.ts`, `src/application/services/meal-service.ts` (004 rules path), `src/application/alerts/alert-pipeline.ts`, tests beside
  - Do: `AiStageNoteProvider.isAvailable(ctx)` = flag ∧ `ai.enabled` ∧ `consentVersion ≥ CURRENT` ∧ key ∧ `keyState ≠ rejected` ∧ online (via port) ∧ no cooldown ∧ within limits; in `logMeal` set `pending` for `not_typical`/`unknown` when available or on-but-offline, else `skipped`; `not_applicable` for `typical`/constraint notes; red-flag kinds cannot reach the AI provider (type-level + runtime assertion); save path makes zero fetches.
  - Tests: service — status per availability state; `typical`/no rule alert → no request; red_flag assertion throws; fetch spy 0 during save; rule note returned immediately.
  - Satisfies: AC3.1, AC3.5, AC3.6, AC3.7
- [ ] 011-C6 — Refinement handler
  - Files: `src/application/alerts/ai-refinement.ts`, `src/application/alerts/ai-refinement.test.ts`
  - Do: `processMeal(mealId)` / `refineOne(alertId)` with FIFO queue (1 concurrent); cache hit → no request; guard → one tx: put AI alert (fields per AC3.2, `status` copied, `dedupKey 'ai:<id>'`, `aiModel`), rule alert `done`, cache row; idempotency re-read (skip deleted/done/existing dedup); failures increment `refinementAttempts` → `failed` at 3; 401/403 → `keyState='rejected'` + failed; 400/404 → failed; 429 → cooldown, no attempt; 5xx → attempt + backoff; abort and discard on rule-alert soft delete (item edit/remove, spec 004 cascade incl. AI alert); `assessment='typical'` still stored, nothing else changes.
  - Tests: service — exact AI alert fields + rule `done` in one tx; cache hit; each error path; 3 attempts → failed; deleted item aborts/discards; typical stored; no meal/food/stage writes.
  - Satisfies: AC3.2, AC3.8, AC5.2, AC5.3, AC5.4, AC5.5, AC5.7, AC6.2
- [ ] 011-C7 — `ai-notes` module, reconcile, Refine this note, Delete all
  - Files: `src/app/modules.ts`, `src/features/ai-notes/index.ts`, `src/application/reconcile.ts`, `src/application/alerts/ai-refinement.ts`, tests beside
  - Do: module (`VITE_FLAG_AI_NOTES`, enablement = `settings.ai.enabled`, `meal.saved → processMeal`, `moreRows` entry); reconcile on `app.started`, `network.online`, `day.rolledOver` → `processPending()` (pending ≤ 7 days oldest first within limits; older → `skipped`); `requestRefinement(alertId)` sets skipped → pending and triggers one refinement when available; verify Delete all (spec 007) removes `secrets` and `aiNoteCache` with the DB.
  - Tests: service — offline: no attempt, stays pending, processed on `network.online`; 7-day cutoff; idempotent re-run; Refine this note path; Delete all leaves no secret/cache.
  - Satisfies: AC2.5, AC3.1, AC3.7, AC5.1

## Phase D — UI: AI settings, consent, note display
Goal: UX §6.12 `/more/ai`, F4 step 5, F14 and §6.9 source label implemented with spec copy · Exit criteria: RTL tests green (role/label); key never shown in full after save.
- [ ] 011-D1 — `/more/ai` settings screen
  - Files: `src/features/ai-notes/components/AiSettingsScreen.tsx`, `ApiKeyField.tsx`, `WhatIsSent.tsx`, `src/features/ai-notes/strings.ts`, tests beside
  - Do: intro, "What is sent / Never sent" (disclosure copy; constraints line live with checkbox), key input (`type=password`, show toggle, `autocomplete=off`, `spellcheck=false`, never prefilled), Save key (invalid → "This doesn't look like a Claude API key."), masked display, Test with the four result messages, Remove key + confirm, toggle disabled with "Save a key to turn this on", offline banner, status lines (key rejected, model unavailable, "Add your key to use AI notes on this phone."), `document.title` "HealthTracker — AI stage notes".
  - Tests: RTL — first-run state; save valid/invalid; masked after save; each Test message; remove confirm; checkbox updates list; offline banner; rejected and model-unavailable messages.
  - Satisfies: AC1.1, AC1.3, AC2.1, AC2.2, AC2.3, AC5.1, AC5.3, AC5.5
- [ ] 011-D2 — Consent sheet and Advanced section
  - Files: `src/features/ai-notes/components/{ConsentSheet,AdvancedSettings}.tsx`, tests beside
  - Do: consent sheet with full disclosure on first enable or outdated `consentVersion` — "I understand, turn on" → `acceptConsent`, "Not now" leaves off; "Advanced ▾" model override input with validation and "Reset to default" (shows `DEFAULT_AI_MODEL`).
  - Tests: RTL — sheet appears only when needed; both actions; override invalid/valid/reset.
  - Satisfies: AC1.2, AC7.1
- [ ] 011-D3 — AI note display
  - Files: `src/features/ai-notes/components/{StageNoteDisplay,RefinedLabel}.tsx` (exported via `index.ts`), integrations in `src/features/alerts` and `src/features/meals` (detail, entry card, Today alerts card, `/alerts`), tests beside
  - Do: show latest non-superseded note; "Refined with AI · Show basic note" reveals retained rule text; "Refining note…" while pending + online (static "…" under reduced motion); failed → "Couldn't refine — basic note kept." (meta, no retry prompt); polite "Note updated." when an AI note arrives on an open screen.
  - Tests: RTL — each state; show basic note toggle; live-region announcement; reduced-motion variant.
  - Satisfies: AC3.3, AC3.4
- [ ] 011-D4 — "Refine this note" action
  - Files: `src/features/ai-notes/components/RefineThisNote.tsx`, alert detail integration, test beside
  - Do: on skipped rule alerts, show "Refine this note" only when AI is available; tap → `requestRefinement`.
  - Tests: RTL — hidden when unavailable; tap sets pending and triggers one request (stub).
  - Satisfies: AC3.7

## Phase E — Privacy suite, E2E, upgrade rehearsal, docs
Goal: privacy guarantees and the upgrade are proven end to end · Exit criteria: privacy suite, E2E (mocked Anthropic + offline), upgrade rehearsal green; docs updated.
- [ ] 011-E1 — Privacy and no-request test suite
  - Files: `src/application/alerts/ai-stage-check.test.ts`, `src/test/privacy/api-key-leak.test.ts`
  - Do: serialized request body from a rich fixture contains none of: brand, notes, quantities, ISO dates, UUIDs, symptom codes, phone numbers, surgery fields; no-request matrix (flag off, disabled, no consent, old `consentVersion`, no key, rejected, offline, cooldown, over hour/day limit) → fetch spy 0; key absent from JSON/CSV export, `changes`, `drafts`, `meta`, console output (spy), error strings, `document.title`.
  - Tests: unit/service/integration.
  - Satisfies: AC2.4, AC3.1, AC4.1, AC4.2, AC5.1, AC5.3, AC5.4, AC5.6, AC5.8
- [ ] 011-E2 — Playwright AI flow with mocked Anthropic
  - Files: `e2e/ai-notes.spec.ts`
  - Do: 390×844; route guard allows only app origin + mocked `api.anthropic.com`; enter key → consent → log meal with an untagged food → rule note instantly → AI note with "Refined with AI" appears; assert intercepted body keys/values and headers; offline run shows basic note and zero requests.
  - Tests: E2E.
  - Satisfies: AC3.1, AC3.2, AC3.3, AC4.2, AC5.1
- [ ] 011-E3 — Upgrade rehearsal (v1 build → v2 build)
  - Files: `e2e/upgrade-v1-v2.spec.ts`, `src/test/fixtures/db/v1.json`
  - Do: seed IndexedDB at v1 with the synthetic fixture (as the v1 app would), load the v2 build via the SW update prompt; assert data visible and counts unchanged, `backups` snapshot present, no recovery screen; second tab gets `versionchange` reload prompt.
  - Tests: E2E.
  - Satisfies: Data §Migration (supports AC2.5, AC5.7)
- [ ] 011-E4 — Documentation and release checks
  - Files: `docs/platform/DATA_MODEL.md`, `docs/platform/ARCHITECTURE.md`, `docs/platform/SCHEMA_HISTORY.md`, `docs/platform/EXPORT_FORMAT.md`, `docs/USER_GUIDE.md`, `docs/ux/000-app-ui.md` (deltas), `docs/ROADMAP.md`
  - Do: Dexie v2 + `aiNoteCache`, new fields and `meta` keys; canonical-key hashing location; `alerts.csv` columns; user guide "AI stage notes" with the disclosure, key removal and revocation; UX deltas (consent sheet, Advanced, post-save indicators, Test copy); verify `DEFAULT_AI_MODEL` against Anthropic's model list before release and CSP `connect-src` unchanged; roadmap.
  - Tests: n/a (doc review + release checklist).
  - Satisfies: — (Definition of Done)

## AC coverage
| AC | Task(s) |
|---|---|
| AC1.1 | 011-D1 |
| AC1.2 | 011-C4, 011-D2 |
| AC1.3 | 011-B1, 011-C4, 011-D1 |
| AC2.1 | 011-C1, 011-C4, 011-D1 |
| AC2.2 | 011-C2, 011-C4, 011-D1 |
| AC2.3 | 011-C1, 011-C3, 011-C4, 011-D1 |
| AC2.4 | 011-C1, 011-E1 |
| AC2.5 | 011-C7 (with 011-A2 migration safety) |
| AC3.1 | 011-C5, 011-C7, 011-E1, 011-E2 |
| AC3.2 | 011-A3, 011-C6, 011-E2 |
| AC3.3 | 011-D3, 011-E2 |
| AC3.4 | 011-D3 |
| AC3.5 | 011-C5 |
| AC3.6 | 011-C5 |
| AC3.7 | 011-C5, 011-C7, 011-D4 |
| AC3.8 | 011-C6 |
| AC4.1 | 011-B1, 011-E1 |
| AC4.2 | 011-B2, 011-C2, 011-E1, 011-E2 |
| AC4.3 | 011-C2 |
| AC5.1 | 011-C7, 011-D1, 011-E1, 011-E2 |
| AC5.2 | 011-C2, 011-C6 |
| AC5.3 | 011-C4, 011-C6, 011-D1, 011-E1 |
| AC5.4 | 011-B4, 011-C6, 011-E1 |
| AC5.5 | 011-C6, 011-D1 |
| AC5.6 | 011-B4, 011-E1 |
| AC5.7 | 011-B1, 011-C3, 011-C6 (store from 011-A1/A2) |
| AC5.8 | 011-C2, 011-E1 |
| AC6.1 | 011-B3 |
| AC6.2 | 011-C6 |
| AC7.1 | 011-C2, 011-C4, 011-D2 |
| Data §Migration (Dexie v2) | 011-A1, 011-A2, 011-E3 |

## Risks & mitigations
- **First real Dexie migration (high):** a bad upgrade could block the app or lose data. Mitigation: migration lands first (Phase A) with fixture, full-chain, failure-injection and stale-tab tests; pre-migration snapshot to `backups`; recovery screen with raw export; real-browser upgrade rehearsal (011-E3); `regression-impact-analyzer` on `src/db`.
- **Schema is not flag-gated:** once v2 is deployed, a pre-v2 build cannot open the DB (Dexie `VersionError`). Merge 011-A1 to main only when v3 is release-ready, or accept that every later build is ≥ v2; never ship a build that removes v2.
- **Payload leakage (privacy, high):** single builder, `.strict()` schema, typed client port, body/headers tests, E2E interception, network guard.
- **Spec gap — hashing in domain:** `canonicalKey` is specified in `domain/alerts`, but SHA-256 needs WebCrypto, which domain may not import. Domain returns the canonical string; hashing happens in `repositories/dexie` (C3). Record in ARCHITECTURE.
- **Spec gap — 004 code change:** `refinementStatus` assignment (pending/skipped) modifies the v1 rules path in `meal-service.ts` (v1 sets `not_applicable`); covered by 011-C5 tests plus 004 regression tests.
- **Spec gap — Test copy:** AC2.2 messages differ from UX §6.12 ("Couldn't connect. Check the key or your internet."); spec copy used, UX delta noted.
- **Proposed-only items:** OQ-2 (send allergies + intolerances only), OQ-5 (30/h, 200/day, 30-day TTL), OQ-6 (no per-note delete) implemented as written.
- **Model retirement:** `DEFAULT_AI_MODEL` verified before release; 400/404 → "model isn't available" message + Advanced override.
- **AI wording sounding like advice:** reviewed prompt, guard regex, rule note always retained and labelled.
- **Key exposure on device:** honest disclosure; CSP forbids third-party scripts; key never logged/exported.

## Rollback / data safety
- Dexie v2 is additive (new empty store, no row transforms); data in v1 tables is untouched and a JSON snapshot is written to `backups` before the upgrade; a failed upgrade leaves v1 intact and offers export.
- Dexie versions cannot be downgraded: rollback = fix-forward (v3 schema) or `VITE_FLAG_AI_NOTES=false` while keeping v2 registered; never remove `aiNoteCache` without a new version + migration.
- `aiNoteCache`, `secrets`, `meta.ai*` are never exported; `exportVersion` stays 1; AI alerts are exported as user records (additive fields).
- Rule alerts are always retained; AI never changes meals, foods, stages, or tolerance; "Remove key" and "Delete all" fully remove the secret and cache.
- High-risk paths (`src/db`, export format, `meal-service.ts`): `regression-impact-analyzer` required.

## Verification
- `npm run lint && npm run typecheck && npm test` (incl. migration and privacy suites)
- `npm run test:e2e` (mocked Anthropic flow, offline run, upgrade rehearsal, network guard)
- `npm run build && npm run preview`; on a phone: install the v1 build, log data, update to the v2 build via the banner → data intact, Settings shows a backup; add a real key (test account), Test → "Connected."; consent; log an untagged food → basic note instantly, refined note follows; airplane mode → basic note only, refinement later on reconnect; Remove key → toggle off, no requests (check in remote devtools network panel); export JSON/CSV and confirm no key; Delete all → key gone.

## Done checklist
- [ ] All spec 011 acceptance criteria met and checked off in the spec
- [ ] Tests per `testing.md` pass (migration v1 → v2 + full chain, privacy allowlist and no-request matrix, service, RTL, E2E incl. offline and mocked Anthropic); `npm run lint` and `npm run typecheck` clean
- [ ] `code-reviewer` run with no open blocking findings
- [ ] `regression-impact-analyzer` run (touches `db/`, `domain/alerts`, export format, meal service)
- [ ] Docs updated (USER_GUIDE AI notes; DATA_MODEL, ARCHITECTURE, SCHEMA_HISTORY, EXPORT_FORMAT)
- [ ] Roadmap status updated
