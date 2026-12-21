# Health Data, Privacy & Safety Rules

This app holds sensitive personal health information. These rules override convenience.

## Data location
- All data lives on the device (IndexedDB). No backend, analytics, or telemetry.
  Fonts, icons, and libraries are bundled, not loaded from CDNs at runtime.
- **Single permitted network call (v3): AI stage-check note** via the Claude API, using the user's own API key
  stored on the device. Payload is limited to food name, preparation, current diet stage, and (if the user opts in)
  their listed diet constraints — never symptoms, dates, profile/identity, or other entries. Works without it:
  the rule-based note is always shown first, and the entry always saves. Any other network use needs an ADR.
  The payload is the typed `StageCheckInput` allowlist (ADR-0005); CSP limits `connect-src` to `'self'` and
  `https://api.anthropic.com` (ADR-0012).
- The API key lives only in the `secrets` table (WebCrypto-wrapped); it is never exported, synced, logged, put in
  drafts/URLs/change log, or shown unmasked. "Delete all my data" removes it.
- Any future sync/backup feature requires an ADR, encryption at rest and in transit, and explicit opt-in.
- Do not put health data in URLs, `console.log`, error messages shown to third parties, or service-worker caches.

## Export & deletion
- Export (CSV and JSON) happens only on an explicit user action and is the user's backup path.
- Provide full import of a JSON export (round-trip safe) so data survives device changes.
- Deletion is soft by default (`deletedAt`) with an undo window; "Delete all my data" is a hard,
  confirmed action.

## Medical safety
- The app is a journal, not a medical device. No diagnoses, food recommendations, or treatment advice.
- Correlation results are labeled as observations ("Reactions were logged after 4 of 5 dairy meals"),
  never causal claims ("Dairy causes your symptoms"). Show sample size with every correlation.
- Red-flag entries (fever, repeated vomiting, severe pain ≥ 8, bleeding, no bowel movement/gas for N days)
  show a light, static, calm notice suggesting the user mention it to the care team — a dismissible, non-modal
  inline notice after save, never blocking, no call button, never AI-generated. Stored as an Alert. Thresholds
  (one constants module) and wording are set in specs 005/006.
- Stage-check notes are informative only ("Not typical for the Full Liquid stage"), never block saving,
  and are stored as Alerts. Diet stages are set by the user as advanced by their physician; the app never advances them.
- Food tolerance status (Tolerated/Caution/Avoid/Not tried) is always set by the user; the app only shows evidence.
- Never invent nutritional facts. Nutrition data, if added, must come from a cited source.

## Test data
- Use synthetic fixtures only. Never commit real personal entries, exports, or screenshots containing them.
