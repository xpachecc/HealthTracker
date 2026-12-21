# ADR-0009 — Correlation method and observation wording
Status: Accepted · Date: 2026-10-24 · Related: D3, D4, D14, health-data-privacy.md, ARCHITECTURE §9

## Context
The user wants to learn which foods they tolerate. The app must show patterns as observations with sample sizes,
never causal claims or recommendations. Meals contain several foods; every reaction is either linked by the user to ≥ 1 meal or marked
"not food-related" (D18 — "not sure" was removed).

## Decision
- **Exposure**: a live meal containing the food (`foodId`), `percentEaten` absent or > 0; one per meal.
- **Followed by reaction**: linked only — `reaction.mealIds` contains the meal (no time limit). No timing-only
  attribution (rev 3, D18). Reactions the user marked **not food-related** (`notFoodRelated = true`, `mealIds = []`)
  never count. Optional min severity.
- **Rates**: food rate `k/n`; baseline `K/N` over all eligible meals under the same filters; breakdowns by preparation
  and by diet stage at `eatenAt`; mean of per-exposure max severity.
- **Thresholds**: n = 0 "not tried"; 1–2 counts only; 3–4 counts + % tagged "few observations"; ≥ 5 with N ≥ 20 adds
  baseline and a neutral comparison label via Wilson 90 % interval (above / similar / below "your overall rate").
- **Wording** from reviewed templates in `domain/correlation/wording.ts`, always with counts and the fixed caveat
  that meals contain several foods and this is an observation to discuss with the care team.
- Pure, O(M + R) via a meal-id → reactions map; Web-Worker-ready.

## Consequences
- + Honest, explainable numbers a care team can verify from raw export.
- + The same exposure logic powers food evidence (v1), reintroduction metrics (v2), and the tolerance table (v3).
- − Co-occurring foods confound results; disclosed, not modeled.
- − Wilson labels are a heuristic, not a significance test; wording avoids implying certainty.

## Alternatives considered
- **Regression / multi-food attribution models** — opaque, data-hungry, and invites causal reading.
- **p-values / chi-square** — false precision with small n; misread as proof.
- **Use `onsetMinutes` instead of timestamps** — user estimates are optional and noisy; kept as display data.

## Amendments
- 2026-10-24 (rev 2) — Timed matching narrowed to `linkUnsure = true`. Specs 004/005/009/010 and UX D-15 define
  `mealIds = []` + `linkUnsure = false` as the user's explicit "Not food-related" answer; counting it would contradict
  the user. A reaction cannot be saved without a link choice (≥1 meal or "Not food-related", spec 005; D18). One shared
  implementation: `domain/correlation/exposures.ts#isFollowedBy`, used by food evidence (004), `food.cleanExposures`
  (009) and the tolerance table (010). Reports show linked and timed counts separately; timed is included by default.
  *Superseded by rev 3.*
- 2026-10-24 (rev 3, grill D18 — user decision) — **Timed matching removed.** "Not sure" is not data: the reaction
  form requires a meal link (window suggestions + "Earlier meal…" picker) or an explicit "Not food-related";
  `Reaction.linkUnsure` is replaced by `notFoodRelated` (`notFoodRelated ⇔ mealIds = []`). `isFollowedBy` uses explicit
  links only, for food evidence (004), reintroduction resets (009 — only foods in the linked meals) and the tolerance
  table (010, timed split and toggle removed). `W` remains only for meal suggestions and the reintroduction waiting
  window.
