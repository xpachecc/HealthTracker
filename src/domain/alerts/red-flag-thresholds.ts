// Red-flag thresholds (spec 005 B6, spec 006; final v1 defaults — grill Q1 resolved 2026-10-24, D17). The one
// constants module for red-flag values: tune them here without touching rules or UI (health-data-privacy.md).

export const RED_FLAG_THRESHOLDS = {
  /** `redflag.severe_pain`: pain-group symptom (spec 005) or check-in pain (spec 006) at or above this 0–10 value. */
  severePain: 8,
  /** `redflag.fever` (spec 006 check-in temperature): at or above 38.0 °C … */
  feverC: 38.0,
  /** … or, for a temperature entered in °F, at or above 100.4 °F. */
  feverF: 100.4,
  /** `redflag.vomiting_repeated`: Σ vomit counts at or above this … */
  vomitingCount: 3,
  /** … within this many hours, ending at the new reaction's `observedAt`. */
  vomitingWindowHours: 24,
  /** `redflag.no_bm_gas` (spec 006): consecutive check-in days with no bowel movement and no gas (bowel module). */
  noBmGasDays: 3,
  /** `redflag.no_bm_gas` (spec 006): days with 0 ostomy emptyings and no gas (ostomy module). */
  noOutputGasDaysOstomy: 1,
} as const;

/** Recency guard: reactions observed more than this many hours before now are never evaluated (backfills, imports). */
export const RED_FLAG_RECENT_HOURS = 48;
