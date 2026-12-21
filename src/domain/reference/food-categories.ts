// Food category reference (DATA_MODEL §2, spec 004 DM-004-5, ADR-0013). Single-valued; fiber is a tag, not a
// category. Codes are a persistent contract; labels are resolved from `features/foods/strings.ts` by code.
import { z } from 'zod';

export const FOOD_CATEGORY_CODES = [
  'beverage',
  'broth_soup',
  'dairy',
  'lean_protein',
  'legume',
  'refined_grain',
  'whole_grain',
  'fruit',
  'vegetable',
  'fat',
  'sweet',
  'supplement',
  'other',
] as const;
export const FoodCategory = z.enum(FOOD_CATEGORY_CODES);
export type FoodCategory = z.infer<typeof FoodCategory>;
