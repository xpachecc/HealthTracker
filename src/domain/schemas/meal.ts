// Meal aggregate root with embedded MealItems (DATA_MODEL §3.5–3.6, ADR-0007, spec 004 §B2 + DM-004-3/4). Strict.
// `localDate` and `foodIds` are derived by domain code at write time, never taken from forms or imports. The static
// `MealSchema` validates stored/imported rows; forms and services also apply `mealSchemaAt(now)` for
// `eatenAt ≤ now + 5 min` (the clock comes from the injected `Clock`, never `Date.now()`).
import { z } from 'zod';
import { Preparation } from '../reference/preparations';
import { QuantityUnit } from '../reference/units';
import { BaseEntitySchema, Instant, LocalDate, NameText, NotesText, Uuid, limitedText } from './common';
import { BrandText, MlPerUnit, isCountUnit } from './food';

export const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack', 'drink'] as const;
export const MealType = z.enum(MEAL_TYPES);
export type MealType = z.infer<typeof MealType>;

export const MEAL_LIMITS = {
  minItems: 1,
  maxItems: 30,
  quantityMax: 10_000,
  preparationOther: 60,
  /** Allowed clock skew for `eatenAt` in the future (backdating is unlimited). */
  futureToleranceMs: 5 * 60_000,
} as const;

/** Validation issue messages are stable codes (ADR-0013); user-facing copy lives in `features/meals/strings.ts`. */
export const MEAL_ISSUES = {
  preparationOtherRequired: 'meal.item.preparationOther.required',
  preparationOtherNotAllowed: 'meal.item.preparationOther.notAllowed',
  mlPerUnitNotAllowed: 'meal.item.mlPerUnit.notAllowed',
  eatenAtInFuture: 'meal.eatenAt.inFuture',
} as const;

/** Object shape without cross-field rules (use for `.pick()` in forms); storage uses `MealItemSchema`. */
export const MealItemObjectSchema = z
  .object({
    /** Stable within the meal; Alerts reference it (`relatedType: 'meal_item'`). */
    id: Uuid,
    foodId: Uuid,
    /** Snapshot of the food name at log time. */
    foodName: NameText,
    /** Snapshot of the brand at log time. */
    brand: BrandText.optional(),
    preparation: Preparation,
    preparationOther: limitedText(MEAL_LIMITS.preparationOther).optional(),
    quantity: z.number().positive().max(MEAL_LIMITS.quantityMax),
    unit: QuantityUnit,
    /** UI offers 25/50/75/100; absent = 100; `0` = not an exposure. */
    percentEaten: z.number().int().min(0).max(100).optional(),
    proteinG: z.number().min(0).optional(),
    fiberG: z.number().min(0).optional(),
    isFluid: z.boolean(),
    /** Snapshot of `Food.mlPerUnit` when the item's count unit equals the food's default unit (DM-004-3). */
    mlPerUnit: MlPerUnit.optional(),
  })
  .strict();

export const MealItemSchema = MealItemObjectSchema.superRefine((item, ctx) => {
  if (item.preparation === 'other' && item.preparationOther === undefined) {
    ctx.addIssue({ code: 'custom', path: ['preparationOther'], message: MEAL_ISSUES.preparationOtherRequired });
  }
  if (item.preparation !== 'other' && item.preparationOther !== undefined) {
    ctx.addIssue({ code: 'custom', path: ['preparationOther'], message: MEAL_ISSUES.preparationOtherNotAllowed });
  }
  if (item.mlPerUnit !== undefined && !isCountUnit(item.unit)) {
    ctx.addIssue({ code: 'custom', path: ['mlPerUnit'], message: MEAL_ISSUES.mlPerUnitNotAllowed });
  }
});

export type MealItem = z.infer<typeof MealItemSchema>;
export type MealItemInput = z.input<typeof MealItemSchema>;

/** Object shape without the clock rule (use for `.pick()` in forms). */
export const MealSchema = BaseEntitySchema.extend({
  eatenAt: Instant,
  /** Derived from `eatenAt` + `tz` (ADR-0008). */
  localDate: LocalDate,
  mealType: MealType,
  items: z.array(MealItemSchema).min(MEAL_LIMITS.minItems).max(MEAL_LIMITS.maxItems),
  /** Derived: distinct `items[].foodId` (multiEntry index `*foodIds`). */
  foodIds: z.array(Uuid),
  notes: NotesText.optional(),
}).strict();

export type Meal = z.infer<typeof MealSchema>;
export type MealInput = z.input<typeof MealSchema>;

/** `MealSchema` plus `eatenAt ≤ now + 5 min` (spec 004 B2); `now` comes from the injected Clock. */
export function mealSchemaAt(now: Date) {
  const latest = now.getTime() + MEAL_LIMITS.futureToleranceMs;
  return MealSchema.superRefine((meal, ctx) => {
    if (Date.parse(meal.eatenAt) > latest) {
      ctx.addIssue({ code: 'custom', path: ['eatenAt'], message: MEAL_ISSUES.eatenAtInFuture });
    }
  });
}
