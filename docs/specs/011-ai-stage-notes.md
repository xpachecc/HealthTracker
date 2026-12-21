# 011 — AI-refined stage-check notes (Claude API, user's key, minimal data)
Status: Draft   ·   Milestone: v3   ·   Updated: 2026-10-24

Sources (binding): grill-notes D2, D6, D10, Q4, Q5 · `health-data-privacy.md` (single permitted network call) ·
`docs/ux/000-app-ui.md` F4 step 5, F14, §4.2 (`/more/ai`), §6.9, §6.12 `/more/ai`, §7 (offline), §8 · DATA_MODEL
§3.2 `Settings.ai`, §3.12 Alert, §3.13 `secrets`, `aiNoteCache` · ARCHITECTURE §10, §11.1, §13, §15, §16 ·
ADR-0005, ADR-0010, ADR-0011, ADR-0012. Related specs: 001 scaffold (CSP, network guard), 002 profile
(constraints), 003 stages, 004 meals/foods (rule provider, rule alerts, `refinementStatus`), 007 export/delete-all.

## Problem
The v1 rules note ("Not typical for the Full liquid stage") only knows foods tagged with an earliest stage; for
untagged or unusual foods it can say little. D2 allows an optional refinement through the Claude API using the
user's own key, sending only food name, preparation, current stage, and — if opted in — diet constraints. It must
never delay or block saving, never sound like advice, work as pure enhancement (offline → rules note), and be
provably unable to send anything else.

## Goals / Non-goals
**Goals**
- `/more/ai` settings: consent, enter / test / remove key, on/off, constraint opt-in, advanced model override.
- `AiStageNoteProvider` refining rule stage notes after save, with a typed allowlisted payload (`StageCheckInput`),
  a reviewed prompt template, output guard, timeouts, retries, client-side rate limits, result cache.
- Refined text stored as a new `Alert{source:'ai', supersedesId}`; rule note always shown first and retained.
- Tests proving no disallowed field can ever be sent and no request happens without module + key + consent + online.

**Non-goals**
- AI for red flags or any other alert kind (D10, ADR-0005). AI chat, food suggestions, nutrition lookup.
- Refining before save (UX F4 step 5 suggests it; ADR-0005 runs from `meal.saved` — see OQ-1).
- Retroactive bulk refinement of history; server/proxy; storing the key anywhere but `secrets`.

## User stories & acceptance criteria

### S1 — Understand and consent to what is sent
- [ ] AC1.1: Given AI notes were never set up, When I open `/more/ai`, Then the screen shows the intro, the "What is
  sent / Never sent" lists (copy in §Privacy disclosure), the key field, and the On/Off toggle disabled with helper
  "Save a key to turn this on".
- [ ] AC1.2: Given I save a key and turn the toggle on for the first time (or `consentVersion` < current), Then a consent
  sheet with the full disclosure copy appears; "I understand, turn on" sets `settings.ai.enabled=true`,
  `consentAcceptedAt=now`, `consentVersion=1`; "Not now" leaves it off.
- [ ] AC1.3: Given the "Include allergies/intolerances" checkbox (default unchecked), When checked, Then
  `settings.ai.sendConstraints=true`; the "What is sent" list updates live to show "Your listed allergies and
  intolerances".

### S2 — Enter, test, remove the key
- [ ] AC2.1: Given I paste a key, When it is trimmed and matches `^sk-ant-[A-Za-z0-9_-]{20,200}$`, Then "Save key"
  encrypts it (AES-GCM, non-extractable wrap key) into `secrets['anthropic_api_key']`, clears the input, and displays
  it masked as "sk-ant-…<last 4>"; otherwise inline "This doesn't look like a Claude API key." and nothing is stored.
- [ ] AC2.2: Given a saved key, When I tap "Test", Then exactly one request is sent with the fixed test body
  (no user data; §Test request) and the result shows "Connected." (2xx), "Key not accepted." (401/403), "Couldn't
  connect. Check your internet." (network/timeout), or "The service is busy — try again later." (429/5xx/529).
- [ ] AC2.3: When I tap "Remove key" and confirm, Then the secret row is deleted, `settings.ai.enabled=false`,
  `aiNoteCache` is cleared, all rule alerts with `refinementStatus='pending'` become `'skipped'`, and no further
  requests are possible.
- [ ] AC2.4: The key never appears in: exports (JSON/CSV), `changes`, `drafts`, `meta`, console output, error text,
  URLs, `document.title`, or service-worker caches; the full key is never displayed again after saving.
- [ ] AC2.5: Given "Delete all my data" (spec 007), Then the `secrets` row and `aiNoteCache` are removed with the DB.

### S3 — Refinement after save
- [ ] AC3.1: Given AI is available (module flag on, `settings.ai.enabled`, consent current, key present,
  `navigator.onLine`), When I save a meal producing a rule stage note with outcome `not_typical` or `unknown`, Then the
  save completes and shows the rule note without waiting (save path makes zero network calls), and the rule alert has
  `refinementStatus='pending'`.
- [ ] AC3.2: Then the `meal.saved` handler sends one request per pending alert (max 1 concurrent) and, on a valid
  response, stores a new Alert `{kind:'stage_note', source:'ai', message:<note>, relatedType/relatedId/
  relatedParentId/stageCode copied from the rule alert, ruleId:'stage.ai_refined', supersedesId:<ruleAlertId>,
  dedupKey:'ai:<ruleAlertId>', aiModel:<model id>, status:<rule alert's status>}` and sets the rule alert
  `refinementStatus='done'` in the same transaction.
- [ ] AC3.3: Then meal detail, entry card, Today alerts card, and `/alerts` show the AI note (latest non-superseded) with
  the label "Refined with AI · Show basic note"; "Show basic note" reveals the retained rule text; screen readers hear
  "Note updated." politely when it appears on an open screen.
- [ ] AC3.4: While pending and online, the note shows "Refining note…" (static "…" under reduced motion); on final
  failure it shows "Couldn't refine — basic note kept." in meta style, with no retry prompt.
- [ ] AC3.5: Given the rule outcome is `typical` or there is no rule alert, Then no request is made.
- [ ] AC3.6: Given a red-flag alert, Then no AI provider is invoked (type-level and runtime assertion).
- [ ] AC3.7: Given a rule alert created while AI was unavailable for reasons other than offline (off, no key, no
  consent), Then its `refinementStatus='skipped'`; alert detail offers "Refine this note" which, when AI is available,
  sets it `pending` and triggers one refinement.
- [ ] AC3.8: Given I edit a meal and remove or change an item, Then (per spec 004) the old rule alert is soft-deleted and
  its AI alert (if any) is soft-deleted in the same transaction; a pending request for it is aborted and its result
  discarded.

### S4 — Payload allowlist
- [ ] AC4.1: The only data passed to the AI client is a `StageCheckInput` built by `buildStageCheckInput(item,
  stageCode, profile, settings)`: `foodName` (= `MealItem.foodName`, ≤ 120), `preparation` (code; `other` sent as
  `other`, never `preparationOther`), `stageCode` (the rule alert's `stageCode` = stage at `eatenAt`), and
  `constraints` only when `sendConstraints=true` (= `profile.allergies ∪ profile.intolerances`, each ≤ 60, ≤ 20 items,
  sorted); `StageCheckInputSchema` is `.strict()`.
- [ ] AC4.2: The serialized request body has exactly the top-level keys `model, max_tokens, temperature, system,
  messages`; `messages` has one user message whose text equals `renderUserPrompt(input)`; no other user data appears
  anywhere in body, URL, or headers.
- [ ] AC4.3: Headers are exactly `content-type: application/json`, `x-api-key`, `anthropic-version: 2023-06-01`,
  `anthropic-dangerous-direct-browser-access: true`; fetch options `credentials:'omit'`, `cache:'no-store'`,
  `referrerPolicy:'no-referrer'`; URL `https://api.anthropic.com/v1/messages`.

### S5 — Errors, offline, timeouts, rate limits
- [ ] AC5.1: Given offline, Then no request is attempted, the alert stays `pending`, and `/more/ai` shows "You're
  offline — basic notes will still appear."; on `network.online` and `app.started`, reconcile processes pending alerts
  created within the last 7 days (older pending → `skipped`).
- [ ] AC5.2: Given no response within 8 s, Then the request is aborted and counted as a failed attempt; after 3 failed
  attempts `refinementStatus='failed'`.
- [ ] AC5.3: Given HTTP 401/403, Then `meta.aiStatus.keyState='rejected'`, the alert is `failed` (no retry), no further
  requests are sent until the key is re-saved or a Test succeeds, and `/more/ai` shows "Your key wasn't accepted.
  Basic notes still appear."
- [ ] AC5.4: Given HTTP 429, Then no attempt is counted, `meta.aiStatus.cooldownUntil = now + (retry-after seconds ??
  60 s)` (max 15 min), and requests resume after it; Given 5xx/529, Then attempt counted and retried via reconcile
  with backoff 30 s, 2 min.
- [ ] AC5.5: Given HTTP 400/404 (e.g. retired model), Then `failed` without retry and `/more/ai` shows "The selected
  model isn't available. Check Advanced settings."
- [ ] AC5.6: Client-side limits: ≤ 1 concurrent request, ≥ 1 s between requests, ≤ 30 requests per rolling hour and
  ≤ 200 per local day (counters in `meta.aiUsage`); beyond a limit, alerts stay `pending` until allowed.
- [ ] AC5.7: Given an identical `StageCheckInput` (same normalized food name, preparation, stage, constraints) refined in
  the last 30 days, Then the cached result in `aiNoteCache` is used and no request is sent.
- [ ] AC5.8: Errors never show codes or health data and never log request/response bodies.

### S6 — Output guard
- [ ] AC6.1: Given a response, Then it must parse as JSON `{ "assessment": "typical"|"not_typical"|"unsure", "note":
  string }`; `note` is plain text, 1–300 chars, ≤ 3 sentences, no URLs/markdown/HTML, no digits other than in the
  stage name, and matches none of the banned patterns (§Guard); otherwise the attempt fails and the rule note stands.
- [ ] AC6.2: Given `assessment='typical'` for a rule `not_typical` note, Then the AI note is still stored (informative
  text only) and the rule alert is retained; no outcome changes any meal, food, or stage data.

### S7 — Model choice
- [ ] AC7.1: The default model is the constant `DEFAULT_AI_MODEL` in `infra/anthropic-client.ts`; "Advanced ▾" on
  `/more/ai` allows `settings.ai.modelOverride` matching `^claude-[a-z0-9.-]{3,60}$`; "Reset to default" clears it.

## Data
**Existing (used as defined):** `Settings.ai {enabled, consentAcceptedAt?, sendConstraints, modelOverride?}`;
`secrets` (`anthropic_api_key`, `wrap_key`); Alert fields `source:'ai'`, `supersedesId`, `refinementStatus`,
`refinementAttempts`; planned `aiNoteCache`.

**DATA_MODEL change required**
| Change | Type | Notes |
|---|---|---|
| `Settings.ai.consentVersion` | int ≥ 1, optional | re-consent when the disclosure/allowlist changes; current = 1 |
| `Alert.aiModel` | string ≤ 80, optional | only when `source='ai'`; audit of which model wrote the text |
| `Alert.ruleId` value `stage.ai_refined` | code | for AI alerts |
| `refinementStatus` semantics | doc | `pending` only if AI available (or offline with AI on) at rule-alert creation; else `skipped`; `not_applicable` for `typical` outcomes (spec 004 sets on creation) |
| `meta` keys `aiStatus`, `aiUsage` | infra, never exported | `aiStatus: { keyState: 'untested'\|'ok'\|'rejected'; lastCheckedAt?: Instant; cooldownUntil?: Instant }`; `aiUsage: { hourStarts: Instant[]; day: LocalDate; dayCount: int }` |
| `aiNoteCache` (Dexie **v2**, planned) | `'key, createdAt'` | `{ key: sha256(canonical StageCheckInput + model); result: { assessment; note }; createdAt }`; TTL 30 days; ≤ 500 rows (oldest evicted); never exported; cleared on Remove key and Delete all |
| `secrets` | unchanged | ADR-0012 |

**Migration (first real Dexie migration, ADR-0011):** `db/versions/v2.ts` adds store `aiNoteCache`; no row
transforms. Pre-migration snapshot to `backups`; fixture test v1 → v2 asserts all tables/counts unchanged; full chain
test; `SCHEMA_HISTORY.md` entry. `exportVersion` unchanged (cache not exported; new optional fields additive — add to
the v1 Zod baseline before v1 ships, else an importer no-op step).

**Export / import:** AI alerts are user records → exported (JSON with tombstones; CSV `alerts.csv` adds `ai_model`,
`source_label` "Refined with AI"). `settings.ai` exported; secrets/meta/cache never. After import on a new device:
`enabled` may be true with no key → provider unavailable; `/more/ai` shows "Add your key to use AI notes on this
phone."

## Behavior & rules

### Availability (`AiStageNoteProvider.isAvailable(ctx)`)
`releaseFlag VITE_FLAG_AI_NOTES` ∧ `settings.ai.enabled` ∧ `consentVersion ≥ CURRENT_CONSENT_VERSION` ∧ key present ∧
`keyState ≠ 'rejected'` ∧ `navigator.onLine` ∧ not in cooldown ∧ within rate limits. The `ai-notes` module's runtime
enablement **is** `settings.ai.enabled` (`settings.modules['ai-notes']` is ignored — see OQ-3).

### Pipeline (ADR-0005, ARCHITECTURE §10)
1. Spec 004 rules provider runs synchronously in `logMeal`; rule alerts with `not_typical`/`unknown` get
   `refinementStatus` per the table above.
2. After commit, `meal.saved {mealId}` → `AiRefinementHandler.processMeal(mealId)` → for each pending rule alert:
   check cache → else queue a request (FIFO, 1 concurrent).
3. Reconcile (`app.started`, `network.online`, `day.rolledOver`) → `processPending()` over `alerts` by
   `refinementStatus='pending'` index, created ≤ 7 days ago, oldest first, within rate limits.
4. Response → guard → transaction: put AI alert, update rule alert (`done`), put cache row. Failure → increment
   `refinementAttempts`; `failed` at 3 (or immediately for 400/401/403/404).
5. Idempotency: before writing, re-read the rule alert; skip if deleted, `done`, or an AI alert with
   `dedupKey 'ai:<id>'` exists.

### Prompt template (`domain/alerts/ai-prompt.ts`, reviewed content, versioned `PROMPT_VERSION = 1`)
System prompt:
```
You write one short, neutral note for a personal food journal used after abdominal surgery.
Input: a food name, its preparation, the diet stage the person's care team has set, and optionally
their listed allergies/intolerances.
Say only whether this food and preparation is usually part of that diet stage, in plain words.
Rules: Do not give advice, instructions, recommendations, or warnings. Do not say what the person
should or shouldn't eat. Do not diagnose, mention symptoms, risks, medicines, doses, or emergencies.
Do not mention doctors except to say stage choices belong to the care team. Maximum 2 sentences,
under 280 characters, no lists, no markdown, no numbers except the stage name.
If you are unsure, say it is not clear whether this food is usually part of the stage.
Reply with JSON only: {"assessment":"typical"|"not_typical"|"unsure","note":"..."}
```
User prompt (`renderUserPrompt(input)`, the only place user data enters text):
```
Food: {foodName}
Preparation: {preparationLabel}
Diet stage: {stageName} — {stageDescription}
Listed allergies/intolerances: {constraints joined by ", "}      ← line present only if constraints sent
```
`stageName`/`stageDescription`/`preparationLabel` come from reference content (ADR-0013), not user data.
Request: `max_tokens: 200`, `temperature: 0.2`.

### Guard (`domain/alerts/ai-guard.ts`, pure)
Reject if: JSON invalid or extra keys; note empty or > 300 chars; > 3 sentences; contains URL, `@`, markdown/HTML
markers, or digits outside the stage name; matches (case-insensitive) `\b(should|shouldn't|must|recommend|advise|
try|avoid|safe|unsafe|risk|danger|harm|cause[sd]?|diagnos|symptom|emergency|911|call|dose|dosage|mg|medic(ine|ation))\b`.
Accepted note is stored verbatim (trimmed); UI adds the "Refined with AI" label.

### Test request (`/more/ai` "Test")
Body: `{model, max_tokens: 5, messages:[{role:'user', content:'Reply with the word OK.'}]}` — no user data. Updates
`meta.aiStatus.keyState` and `lastCheckedAt`. Counts toward rate limits.

### Default model
`DEFAULT_AI_MODEL` = a current small, fast Claude model id (candidate `claude-haiku-4-5`), verified against Anthropic's
model list at build time; changed by app release. `modelOverride` lets the user switch when a model is retired.

### Privacy disclosure copy (consent sheet and `/more/ai`)
> **AI stage notes (optional)**
> When this is on and you're online, the app may add a more detailed note after the basic stage note. Your entry
> always saves first, and the basic note is always kept.
>
> **What is sent to Anthropic (the company that makes Claude), using your own API key:**
> • the food name as you typed it, and its preparation (for example "Scrambled eggs, Fried")
> • your current diet stage
> • your listed allergies and intolerances — only if you turn that on
>
> **Never sent:** symptoms, amounts, times or dates, notes, your profile or surgery details, care team, or any other
> entries.
>
> Requests are billed to your Anthropic account and handled under Anthropic's terms. Your key is stored only on this
> phone, encrypted, and is never included in exports. Anyone using this phone with the app open could use it. You
> can remove the key here at any time, or revoke it in your Anthropic account.
>
> AI notes are informative only — not medical advice. Your care team decides your diet stage.

## UX notes
Follow UX §6.12 `/more/ai`, F4 step 5, F14, §6.9 (source label "Refined with AI"). Route `/more/ai`; `document.title`
"HealthTracker — AI stage notes". Deltas: consent sheet on first enable; "Advanced ▾" (model override, Reset);
"Refine this note" action on skipped alert details; refinement indicators appear post-save (meal detail, entry card,
`/alerts`) rather than in the unsaved meal form (OQ-1). Key input `type="password"` with show toggle,
`autocomplete="off"`, `spellcheck=false`; never prefilled.

## Safety & privacy
- Single permitted network call (health-data-privacy.md); CSP `connect-src 'self' https://api.anthropic.com`
  (ADR-0012, spec 001). No other origin, no SDK, no telemetry.
- Payload = `StageCheckInput` only, proven by type (`.strict()`), single builder, and tests (below).
- AI text is informative only, guarded, labelled, and never replaces the rule note; never used for red flags; never
  changes stage, food tolerance, or any entry.
- Key: WebCrypto-wrapped in `secrets`, masked display, excluded from exports/logs/drafts/change log; honest limitation
  disclosed (same-origin code could read it).

## Technical Design
**Architecture fit.** ADR-0005 (provider pipeline), ADR-0012 (key + network policy), ADR-0010 (handler + reconcile
durability), ADR-0011 (v2 migration), ARCHITECTURE §10, §15.

**Domain (pure):** `domain/alerts/stage-check-input.ts` (`StageCheckInputSchema.strict()`, `buildStageCheckInput`,
`canonicalKey(input, model)`), `domain/alerts/ai-prompt.ts` (`SYSTEM_PROMPT`, `renderUserPrompt`, `PROMPT_VERSION`),
`domain/alerts/ai-guard.ts` (`parseAndGuard(raw): GuardResult`), `domain/alerts/rate-limit.ts`
(`canSend(usage, now, tz)`, `recordSend`).

**Ports / infra:**
```ts
// application/ports/ai-stage-note-client.ts
interface AiStageNoteClient {
  refine(input: StageCheckInput, opts: { model: string; signal: AbortSignal }): Promise<AiClientResult>;
  test(opts: { model: string; signal: AbortSignal }): Promise<AiClientResult>;
}
type AiClientResult =
  | { ok: true; raw: string }
  | { ok: false; kind: 'offline' | 'timeout' | 'auth' | 'rate_limited' | 'bad_request' | 'server'; retryAfterS?: number };
// application/ports/secret-store.ts
interface SecretStore { setApiKey(key: string): Promise<void>; getApiKey(): Promise<string | undefined>;
  hasApiKey(): Promise<boolean>; maskedApiKey(): Promise<string | undefined>; removeApiKey(): Promise<void>; }
```
`infra/anthropic-client.ts` implements `AiStageNoteClient` (direct `fetch`, 8 s `AbortController`, `DEFAULT_AI_MODEL`,
request built only from `StageCheckInput` via `renderUserPrompt`); `infra/secret-store.ts` implements `SecretStore`
(AES-GCM, non-extractable wrap key in `secrets`).

**Application:** `application/alerts/providers/ai-stage-check.ts` (`AiStageNoteProvider`),
`application/alerts/ai-refinement.ts` (`processMeal`, `processPending`, `refineOne`, queue, cooldown/backoff),
`application/services/ai-settings-service.ts` (`saveKey`, `testKey`, `removeKey`, `setEnabled`, `acceptConsent`,
`setSendConstraints`, `setModelOverride`). Module `ai-notes`: `releaseFlag 'VITE_FLAG_AI_NOTES'`, event handlers
`meal.saved → processMeal`, reconcile hook `processPending`. Repos: `AlertsRepository.listByRefinementStatus
('pending')`, `AiNoteCacheRepository` (infra table via `repositories/dexie`).

**Feature slice:** `features/ai-notes/` (settings screen, consent sheet, advanced section, "Refined with AI" label
component and "Refine this note" action exported for `features/alerts` and `features/meals`).

## Test plan
| Test | Level | ACs |
|---|---|---|
| `StageCheckInputSchema.strict()` rejects extra keys; `@ts-expect-error` compile test passing a `MealItem`/`Meal` to client | unit + typecheck | 4.1 |
| `buildStageCheckInput` from a fixture meal rich in brand, notes, quantities, dates, preparationOther, symptoms, profile (surgery date, care team): output keys/values exactly allowlisted; constraints only when opted in | unit | 4.1, 1.3 |
| Request builder: body keys exactly `model,max_tokens,temperature,system,messages`; user text == `renderUserPrompt(input)`; serialized body contains none of the fixture's disallowed values (brand, notes, ISO dates, UUIDs, symptom codes, phone numbers, surgery fields); headers/fetch options exact | unit `ai-stage-check.test.ts` | 4.2, 4.3 |
| No request when flag off / disabled / no consent / old consentVersion / no key / rejected / offline / cooldown / over limit (fetch spy count = 0) | service test | 3.1, 5.1, 5.3, 5.4, 5.6 |
| No AI for `typical`, missing rule alert, red_flag (runtime + type) | unit/service | 3.5, 3.6 |
| Save path makes zero fetches and returns rule note; handler creates AI alert with exact fields + rule `done` in one tx | service test (fake-indexeddb, stub client) | 3.1, 3.2 |
| Timeout 8 s (fake timers), 3 attempts → failed; 401/403/400/404 immediate failed; 429 cooldown no attempt; 5xx backoff | service test | 5.2–5.5 |
| Reconcile processes pending ≤ 7 days, older → skipped; idempotent re-run; deleted item aborts/discards | service test | 5.1, 3.8 |
| Cache hit avoids request; TTL; eviction ≤ 500; cleared on Remove key | service + repo | 5.7, 2.3 |
| Guard: valid JSON accepted; each banned pattern, URL, markdown, digits, length, sentences rejected | unit `ai-guard.test.ts` | 6.1 |
| `assessment='typical'` stores note, changes nothing else | service | 6.2 |
| Key format validation, masked display, encrypted at rest (raw `secrets` row ≠ key bytes), remove/delete-all | unit + integration | 2.1, 2.3, 2.5 |
| Key absent from JSON/CSV export, `changes`, `drafts`, `meta`, console (spy), error strings | integration | 2.4, 5.8 |
| Settings screen: disabled toggle, consent sheet, constraint list live update, test results copy, offline banner, advanced override validation | RTL | 1.1–1.3, 2.2, 5.1, 7.1 |
| Alert display: AI note + "Show basic note", refining/failed states, "Note updated." announcement, Refine this note | RTL | 3.3, 3.4, 3.7 |
| Migration v1 → v2 with fixture; full chain; snapshot written | migration test | Data |
| E2E 390×844: route guard allows only app origin + mocked `api.anthropic.com`; enter key → consent → log meal with untagged food → rule note instantly → AI note appears; assert intercepted body keys/values; offline run shows basic note, zero requests | Playwright | 3.1–3.3, 4.2, 5.1 |

## Open questions
| # | Question | Owner | Resolution |
|---|---|---|---|
| OQ-1 | **Conflict:** UX F4 step 5 shows "Refining note…" in the meal form (pre-save); ADR-0005 refines only after save from `meal.saved`. Spec follows ADR (no data sent for items the user may remove). | UX designer | **Architect ruling:** post-save only (ADR-0005 amended); UX F4 to drop pre-save "Refining note…". |
| OQ-2 | **Conflict (minor):** privacy rule says "listed diet constraints"; UX checkbox says "allergies/intolerances". Spec sends allergies + intolerances only (not preferences such as vegetarian). | User | Proposed as written |
| OQ-3 | Module gate duplication: `settings.modules['ai-notes']` vs `settings.ai.enabled`. Spec makes `settings.ai.enabled` the single switch; update DATA_MODEL/ARCHITECTURE wording. | Architect | **Architect ruling:** accepted — `settings.ai.enabled` is the switch (ARCH §5, DATA_MODEL §3.2). |
| OQ-4 | Final default model id and whether to expose override in UI at all (vs release-only). | Architect | **Architect ruling:** `DEFAULT_AI_MODEL` constant verified at build (candidate `claude-haiku-4-5`); override under Advanced. |
| OQ-5 | Rate limits (30/h, 200/day) and cache TTL (30 days) — acceptable cost/latency trade-off for the user? | User | Proposed |
| OQ-6 | Should the user be able to delete individual AI notes (UX §6.9 says alerts aren't deleted individually in v1)? | User | Proposed no |
