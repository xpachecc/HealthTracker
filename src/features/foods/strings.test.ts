import { describe, expect, it } from 'vitest';
import { FOOD_CATEGORY_CODES } from '../../domain/reference/food-categories';
import { FOOD_TAG_CODES } from '../../domain/reference/food-tags';
import { foodStrings } from './strings';

describe('food strings (ADR-0013)', () => {
  it('every category code has a non-empty label', () => {
    expect(Object.keys(foodStrings.category).sort()).toEqual([...FOOD_CATEGORY_CODES].sort());
    for (const code of FOOD_CATEGORY_CODES) expect(foodStrings.category[code].trim()).not.toBe('');
  });

  it('every built-in tag code has a non-empty label', () => {
    expect(Object.keys(foodStrings.tag).sort()).toEqual([...FOOD_TAG_CODES].sort());
    for (const code of FOOD_TAG_CODES) expect(foodStrings.tag[code].trim()).not.toBe('');
  });
});
