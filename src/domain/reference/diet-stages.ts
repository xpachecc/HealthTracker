// Diet-stage reference (grill D1, DATA_MODEL §2, spec 003 §Reference content, ADR-0013). Codes and order are a
// persistent contract; labels, key foods and tips are resolved from `features/diet-stages/strings.ts` by key.
// Descriptions and purposes come from docs/discovery/diet-stages-reference.md (user approval 2026-10-25, OQ-003-4).

export const STAGE_CODES = ['npo', 'clear_liquid', 'full_liquid', 'pureed', 'soft', 'low_residue', 'regular'] as const;
export type StageCode = (typeof STAGE_CODES)[number];

export type StageOrder = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface DietStage {
  code: StageCode;
  order: StageOrder;
  /** Full D1 name key, e.g. `stage.soft.name` → "Mechanical Soft / Soft Foods". */
  nameKey: string;
  /** Short name key (UX §3.5), e.g. `stage.soft.short` → "Soft foods". */
  shortKey: string;
  /** D1 key-food line key. */
  keyFoodsKey: string;
  descriptionKey: string;
  purposeKey: string;
}

/** All seven stages, ordered by `order` (1–7). */
export const DIET_STAGES: readonly DietStage[] = STAGE_CODES.map((code, index) => ({
  code,
  order: (index + 1) as StageOrder,
  nameKey: `stage.${code}.name`,
  shortKey: `stage.${code}.short`,
  keyFoodsKey: `stage.${code}.keyFoods`,
  descriptionKey: `stage.${code}.description`,
  purposeKey: `stage.${code}.purpose`,
}));

export function dietStage(code: StageCode): DietStage {
  const stage = DIET_STAGES.find((s) => s.code === code);
  // DIET_STAGES is built from STAGE_CODES, so every code has an entry.
  if (stage === undefined) throw new RangeError(`Unknown diet stage ${code}`);
  return stage;
}

/** Order 1–7 of a stage (NPO = 1 … Regular = 7). */
export const stageOrder = (code: StageCode): StageOrder => dietStage(code).order;

/** The three post-surgical tips (D1), in display order. */
export const POST_SURGICAL_TIP_KEYS = ['tip.smallMeals', 'tip.protein', 'tip.fluidsBetween'] as const;
export type PostSurgicalTipKey = (typeof POST_SURGICAL_TIP_KEYS)[number];
