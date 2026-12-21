# ADR-0012 — API key storage and network policy
Status: Accepted (resolves grill Q4 in principle; UX details in spec 011) · Date: 2026-10-24 ·
Related: D2, ADR-0005, health-data-privacy.md

## Context
v3 adds the only permitted network call: a Claude API request for stage-note refinement with the user's own key on
the device. There is no backend to hold secrets. The app must stay fully functional without the key or network.

## Decision
- **Network policy**: CSP `connect-src 'self' https://api.anthropic.com`, `script-src 'self'`, no third-party scripts
  or runtime CDNs, `Referrer-Policy: no-referrer`. Any new origin requires an ADR. E2E tests fail on any unexpected
  request.
- **Key storage**: `secrets` table; key encrypted with AES-GCM under a **non-extractable** WebCrypto key also stored in
  IndexedDB. Never exported, logged, put in drafts, URLs, the change log, or caches. Displayed masked (last 4).
- **Entry/removal**: Settings → AI notes: paste key, optional "Test key", "Remove key". A one-time consent screen
  lists exactly what is sent (food name, preparation, current stage, constraints only if opted in). "Delete all my
  data" removes the key.
- **Request**: direct `fetch` to the Messages API with `x-api-key`, `anthropic-version`,
  `anthropic-dangerous-direct-browser-access: true`; 8 s timeout; model id constant with settings override.
- **Errors**: calm status, rule note stays, retry via reconcile (max 3); 401 → "key not accepted", no retries.

## Consequences
- + No server; user controls cost and can revoke the key at the provider.
- − Encryption at rest is defense-in-depth only: same-origin code could read the key. Mitigated by CSP and no
  third-party code; documented honestly to the user.
- − Direct browser access exposes the key to the device user (it is their key) — acceptable.

## Alternatives considered
- **Proxy backend holding a shared key** — adds a server and a data path; contradicts privacy rules.
- **Plain IndexedDB / localStorage** — key would appear in raw dumps; localStorage also readable synchronously by
  any same-origin script and survives less predictably.
- **Passphrase-derived key each session** — stronger, but friction for a tired user; possible future option.
