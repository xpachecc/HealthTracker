// Constraint → food-tag map (spec 004 §B8 table, DATA_MODEL §2). Keys are normalized, singularized constraint
// strings (`singular(normalizeName(c))`); a profile constraint whose key is listed matches a food carrying any of the
// mapped tags (B8 step 1).
import type { BuiltInFoodTag } from './food-tags';

export const CONSTRAINT_TAGS: Readonly<Record<string, readonly BuiltInFoodTag[]>> = {
  lactose: ['lactose'],
  dairy: ['dairy', 'lactose'],
  milk: ['dairy', 'lactose'],
  gluten: ['gluten'],
  wheat: ['gluten'],
  egg: ['egg'],
  soy: ['soy'],
  peanut: ['peanut'],
  nut: ['tree_nut', 'peanut'],
  'tree nut': ['tree_nut', 'peanut'],
  sesame: ['sesame'],
  fish: ['fish'],
  shellfish: ['shellfish'],
  caffeine: ['caffeine'],
  coffee: ['caffeine'],
  alcohol: ['alcohol'],
  spicy: ['spicy'],
  'spicy food': ['spicy'],
  fiber: ['high_fiber'],
  'high fiber': ['high_fiber'],
  fat: ['high_fat'],
  fatty: ['high_fat'],
  greasy: ['high_fat'],
  sugar: ['high_sugar'],
  sweet: ['high_sugar'],
  vegetarian: ['meat', 'poultry', 'fish', 'shellfish'],
  vegan: ['meat', 'poultry', 'fish', 'shellfish', 'dairy', 'egg', 'honey'],
};

/** Mapped tags for a normalized constraint key, or `undefined` when the key isn't in the table. */
export function constraintTags(key: string): readonly BuiltInFoodTag[] | undefined {
  return Object.prototype.hasOwnProperty.call(CONSTRAINT_TAGS, key) ? CONSTRAINT_TAGS[key] : undefined;
}
