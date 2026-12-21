// Item values when a food is added to a meal (spec 004 §B3, AC2, AC9, AC14). Pure. The caller supplies the most recent
// live meal item for the food (`meals.listByFood` → max `eatenAt`), if any.
import type { Preparation } from '../reference/preparations';
import type { QuantityUnit } from '../reference/units';
import type { Food } from '../schemas/food';
import type { MealItem } from '../schemas/meal';

export type ItemDefaultsFood = Pick<
  Food,
  'defaultPreparation' | 'defaultQuantity' | 'defaultUnit' | 'isFluidDefault' | 'brand'
>;
export type LastUsedItem = Pick<
  MealItem,
  'preparation' | 'preparationOther' | 'quantity' | 'unit' | 'brand' | 'percentEaten' | 'isFluid'
>;

export interface ItemDefaults {
  /** Absent = no preparation chosen yet (the user must pick one before Save). */
  preparation?: Preparation;
  preparationOther?: string;
  quantity: number;
  unit: QuantityUnit;
  brand?: string;
  /** Absent = not recorded. */
  percentEaten?: number;
  isFluid: boolean;
}

/**
 * Last-used values for the food when it has history, else the food's defaults (`defaultQuantity ?? 1`, no % eaten).
 * Drink mode forces `isFluid = true`. Protein and fiber are never copied (placeholder only, AC14).
 */
export function itemDefaults(
  food: ItemDefaultsFood,
  lastItem: LastUsedItem | undefined,
  { drinkMode }: { drinkMode: boolean },
): ItemDefaults {
  const base: ItemDefaults =
    lastItem !== undefined
      ? {
          preparation: lastItem.preparation,
          preparationOther: lastItem.preparationOther,
          quantity: lastItem.quantity,
          unit: lastItem.unit,
          brand: lastItem.brand,
          percentEaten: lastItem.percentEaten,
          isFluid: lastItem.isFluid,
        }
      : {
          preparation: food.defaultPreparation,
          quantity: food.defaultQuantity ?? 1,
          unit: food.defaultUnit,
          brand: food.brand,
          isFluid: food.isFluidDefault,
        };
  if (drinkMode) base.isFluid = true;
  return dropUndefined(base);
}

function dropUndefined(value: ItemDefaults): ItemDefaults {
  const result: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(value)) if (field !== undefined) result[key] = field;
  return result as unknown as ItemDefaults;
}
