// Spec 004 DM-004-4/5/6 and §B8: reference code lists are persistent contracts (ADR-0013).
import { describe, expect, it } from 'vitest';
import { FoodSchema } from '../schemas/food';
import { buildFood } from '../../test/factories/food';
import { CONSTRAINT_TAGS, constraintTags } from './constraint-tags';
import { FOOD_CATEGORY_CODES } from './food-categories';
import { FOOD_TAG_CODES, FoodTag, isBuiltInFoodTag, isCustomFoodTag } from './food-tags';
import { PREPARATION_CODES } from './preparations';

describe('preparations (DM-004-4)', () => {
  it('has exactly 9 codes with as_is first', () => {
    expect(PREPARATION_CODES).toEqual(['as_is', 'raw', 'boiled', 'steamed', 'baked', 'fried', 'grilled', 'pureed', 'other']);
  });
});

describe('food categories (DM-004-5)', () => {
  it('has exactly the 13 codes; high_fiber is not a category', () => {
    expect(FOOD_CATEGORY_CODES).toEqual([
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
    ]);
  });

  it('FoodSchema rejects an unknown category', () => {
    expect(FoodSchema.safeParse({ ...buildFood(), category: 'high_fiber' }).success).toBe(false);
    expect(FoodSchema.safeParse({ ...buildFood(), category: 'broth_soup' }).success).toBe(true);
  });
});

describe('food tags (DM-004-6)', () => {
  it('has exactly the 22 codes', () => {
    expect(FOOD_TAG_CODES).toEqual([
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
    ]);
  });

  it('allows custom:<slug> tags', () => {
    for (const tag of ['custom:low_fodmap', 'custom:nightshade', 'custom:my-diet-2']) {
      expect(FoodTag.safeParse(tag).success, tag).toBe(true);
      expect(isCustomFoodTag(tag)).toBe(true);
    }
    for (const tag of ['custom:', 'custom:Low FODMAP', 'custom:a b', 'custom:_x', 'Custom:x']) {
      expect(FoodTag.safeParse(tag).success, tag).toBe(false);
    }
    expect(isBuiltInFoodTag('lactose')).toBe(true);
    expect(isBuiltInFoodTag('custom:x')).toBe(false);
  });

  it('FoodSchema rejects unknown tag codes', () => {
    expect(FoodSchema.safeParse({ ...buildFood(), tags: ['nuts'] }).success).toBe(false);
    expect(FoodSchema.safeParse({ ...buildFood(), tags: ['Lactose'] }).success).toBe(false);
    expect(FoodSchema.safeParse({ ...buildFood(), tags: ['lactose', 'custom:low_fodmap'] }).success).toBe(true);
  });
});

describe('CONSTRAINT_TAGS (spec 004 §B8 table)', () => {
  it('equals the B8 table exactly', () => {
    expect(CONSTRAINT_TAGS).toEqual({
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
    });
  });

  it('maps only to built-in tags', () => {
    for (const tags of Object.values(CONSTRAINT_TAGS)) for (const tag of tags) expect(isBuiltInFoodTag(tag)).toBe(true);
  });

  it('constraintTags looks keys up without prototype keys', () => {
    expect(constraintTags('milk')).toEqual(['dairy', 'lactose']);
    expect(constraintTags('peanuts')).toBeUndefined();
    expect(constraintTags('constructor')).toBeUndefined();
  });
});
