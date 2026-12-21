// Food catalog row (DATA_MODEL §3.4, spec 004 §Data incl. DM-004-1/2). Strict. `nameKey` is derived by
// `domain/foods/normalize.ts`; `(nameKey, brandKey)` uniqueness among live foods is enforced by FoodService, not here.
// `tolerance` is user-set only (DATA_MODEL invariant 8).
import { z } from 'zod';
import { FoodCategory } from '../reference/food-categories';
import { FoodTag } from '../reference/food-tags';
import { Preparation } from '../reference/preparations';
import { QuantityUnit, type QuantityUnit as QuantityUnitCode } from '../reference/units';
import { BaseEntitySchema, Instant, NameText, limitedText } from './common';
import { StageCodeSchema } from './diet-stage-entry';

export const FOOD_LIMITS = { brand: 80, mlPerUnitMax: 2000 } as const;

export const TOLERANCES = ['tolerated', 'caution', 'avoid', 'not_tried'] as const;
export const Tolerance = z.enum(TOLERANCES);
export type Tolerance = z.infer<typeof Tolerance>;

/** Units that hold no volume of their own; only these may carry `mlPerUnit` (DM-004-2/3). */
export const COUNT_UNITS = ['piece', 'serving', 'bites', 'sips'] as const satisfies readonly QuantityUnitCode[];

export function isCountUnit(unit: QuantityUnitCode): boolean {
  return (COUNT_UNITS as readonly string[]).includes(unit);
}

/** `> 0, ≤ 2,000` ml per unit (DM-004-2/3). */
export const MlPerUnit = z.number().positive().max(FOOD_LIMITS.mlPerUnitMax);

export const BrandText = limitedText(FOOD_LIMITS.brand);

/** Validation issue messages are stable codes (ADR-0013). */
export const FOOD_ISSUES = {
  mlPerUnitNotAllowed: 'food.mlPerUnit.notAllowed',
} as const;

/** Object shape without the cross-field rule (use for `.pick()` in forms); storage uses `FoodSchema`. */
export const FoodObjectSchema = BaseEntitySchema.extend({
  name: NameText,
  nameKey: z.string().min(1),
  brand: BrandText.optional(),
  category: FoodCategory.optional(),
  /** DM-004-6 codes or `custom:<slug>`. */
  tags: z.array(FoodTag).default([]),
  defaultUnit: QuantityUnit,
  defaultQuantity: z.number().positive().optional(),
  defaultPreparation: Preparation.optional(),
  isFluidDefault: z.boolean(),
  mlPerUnit: MlPerUnit.optional(),
  /** Absent = unknown (spec 004 B7 step 3). */
  earliestStage: StageCodeSchema.optional(),
  proteinGPerUnit: z.number().min(0).optional(),
  fiberGPerUnit: z.number().min(0).optional(),
  tolerance: Tolerance.default('not_tried'),
  toleranceUpdatedAt: Instant.optional(),
  isFavorite: z.boolean().default(false),
  /** "Hide from recents and search"; absent = visible (DM-004-1). */
  hiddenAt: Instant.optional(),
  lastUsedAt: Instant.optional(),
  useCount: z.number().int().min(0),
  /** Seed rows only; seed rows use fixed UUIDs (DM-004-7). */
  seedKey: z.string().min(1).optional(),
}).strict();

export const FoodSchema = FoodObjectSchema.superRefine((food, ctx) => {
  if (food.mlPerUnit !== undefined && !isCountUnit(food.defaultUnit)) {
    ctx.addIssue({ code: 'custom', path: ['mlPerUnit'], message: FOOD_ISSUES.mlPerUnitNotAllowed });
  }
});

export type Food = z.infer<typeof FoodSchema>;
export type FoodInput = z.input<typeof FoodSchema>;
