// Food tag vocabulary (DATA_MODEL §2, spec 004 DM-004-6, ADR-0013). `Food.tags` hold these codes or `custom:<slug>`;
// constraint matching (spec 004 B8) relies on them. Codes are a persistent contract; labels are resolved from
// `features/foods/strings.ts` by code.
import { z } from 'zod';

export const FOOD_TAG_CODES = [
  'lactose',
  'dairy',
  'gluten',
  'egg',
  'soy',
  'peanut',
  'tree_nut',
  'sesame',
  'fish',
  'shellfish',
  'meat',
  'poultry',
  'honey',
  'caffeine',
  'alcohol',
  'spicy',
  'carbonated',
  'high_fiber',
  'high_fat',
  'high_sugar',
  'seeds',
  'skin',
] as const;
export const BuiltInFoodTag = z.enum(FOOD_TAG_CODES);
export type BuiltInFoodTag = z.infer<typeof BuiltInFoodTag>;

/** `custom:<slug>` — slug is lowercase letters/digits, words joined by `_` or `-`. */
export const CUSTOM_TAG_PATTERN = /^custom:[a-z0-9]+(?:[_-][a-z0-9]+)*$/;
export type CustomFoodTag = `custom:${string}`;

export const FoodTag = z.union([
  BuiltInFoodTag,
  z.custom<CustomFoodTag>((value) => typeof value === 'string' && CUSTOM_TAG_PATTERN.test(value), {
    message: 'Not a food tag code',
  }),
]);
export type FoodTag = z.infer<typeof FoodTag>;

export function isBuiltInFoodTag(value: string): value is BuiltInFoodTag {
  return (FOOD_TAG_CODES as readonly string[]).includes(value);
}

export function isCustomFoodTag(value: string): value is CustomFoodTag {
  return CUSTOM_TAG_PATTERN.test(value);
}
