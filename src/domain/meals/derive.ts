// Derived meal fields (DATA_MODEL invariants 1 and 9, ADR-0007/0008). Pure; used by the meals repository write path so
// derived values are never taken from forms or imports.
import { localDateOf } from '../dates/local-date';
import type { InstantString, LocalDateString } from '../schemas/common';
import type { MealItem } from '../schemas/meal';

/** `Meal.foodIds` = distinct `items[].foodId`, in first-appearance order. */
export function mealFoodIds(items: readonly Pick<MealItem, 'foodId'>[]): string[] {
  return [...new Set(items.map((item) => item.foodId))];
}

/** `Meal.localDate` = calendar date of `eatenAt` in the entry's zone. */
export function mealLocalDate(eatenAt: InstantString, tz: string): LocalDateString {
  return localDateOf(eatenAt, tz);
}
