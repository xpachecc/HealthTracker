# ADR-0005 — Alert provider pipeline with hybrid AI
Status: Accepted · Date: 2026-10-24 · Related: D2, D10, ADR-0012, ARCHITECTURE §10, health-data-privacy.md

## Context
D2 requires a gentle stage-check note when a logged food isn't typical for the current stage: instant offline rules,
optionally refined by the Claude API (v3) with a minimal payload. D10 requires red-flag prompts that are static,
reviewed, and never AI-generated. Both are stored as Alerts. Saving must never be blocked or delayed by the network.

## Decision
- A single `StageNoteProvider` interface (`id`, `isAvailable(ctx)`, `check(input, signal)`) with two implementations:
  **RulesStageNoteProvider** (sync, offline; `Food.earliestStage` vs stage open at `eatenAt`, plus constraints if Q5
  says so) and **AiStageNoteProvider** (async, v3; only when module on, key present, consent given, online).
- Input type `StageCheckInput { foodName, preparation, stageCode, constraints? }` is the **privacy allowlist**
  (Zod `.strict()`); the AI client accepts nothing else; a test asserts the serialized body's keys.
- Rules run synchronously inside `logMeal`; the resulting Alert is returned with the save result. Rule alerts with
  outcome `not_typical`/`unknown` get `refinementStatus: 'pending'` when AI is available or on-but-offline (else
  `skipped`); the AI provider runs from the `meal.saved` handler
  and from reconcile (online/app start), max 3 attempts.
- AI output is post-filtered (plain text, length cap, recommendation/dosage guard) and stored as a **new** Alert
  (`source: 'ai'`, `supersedesId` → rule alert). The rule alert is retained.
- **Red flags** use a separate static `RedFlagRules` component producing `kind: 'red_flag'`, `source: 'static'`;
  schema refinement forbids `red_flag` with any other source. Dedup by `dedupKey`.

## Consequences
- + Notes appear instantly offline; AI is pure enhancement; failure modes degrade to the rule note.
- + The privacy boundary is a type plus a test, not a convention.
- + New alert kinds (e.g. medication notes) plug in as providers using the same Alert entity and inbox.
- − Two alerts per refined item; UI shows the latest non-superseded one and history on demand.
- − AI text varies; wording risk managed by the guard, reviewed prompt, and "informative only" framing.

## Alternatives considered
- **AI only** — fails offline and sends data on every entry.
- **Rules only** — no refinement for unknown foods; acceptable fallback, so AI stays optional.
- **Overwrite rule alert with AI text** — loses audit trail of what the app showed.
- **AI for red flags** — rejected by D10 and privacy rules.

## Amendments
- 2026-10-24 (rev 2) — **Refinement happens after save only** (ruling on spec 011 OQ-1 vs UX F4): nothing is sent for
  an item the user may still edit or remove, and the save path stays network-free. The form may say "A more detailed
  note may appear after saving" but never shows "Refining…" pre-save.
- 2026-10-24 (rev 2) — The `ai-notes` module's runtime enablement is `settings.ai.enabled` (+ key, current
  `consentVersion`, online, rate limits); `settings.modules['ai-notes']` is ignored. AI alerts carry `aiModel` and
  `ruleId: 'stage.ai_refined'`; results are cached in `aiNoteCache` (Dexie v2). Constraint notes (`constraint.match`)
  are never refined.
