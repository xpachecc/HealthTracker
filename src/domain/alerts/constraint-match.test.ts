// Spec 004 T20 (AC22, AC23): constraint matching.
import { describe, expect, it } from 'vitest';
import { normalizeName } from '../foods/normalize';
import type { FoodTag } from '../reference/food-tags';
import { matchConstraints, type ProfileConstraints } from './constraint-match';

const food = (name: string, tags: FoodTag[] = []) => ({ nameKey: normalizeName(name), tags });
const profile = (p: Partial<ProfileConstraints>): ProfileConstraints => ({
  allergies: [],
  intolerances: [],
  preferences: [],
  ...p,
});

describe('matchConstraints (T20)', () => {
  it('step 1: tag map — intolerance "Lactose" matches Milk tagged lactose (AC22)', () => {
    expect(matchConstraints(food('Milk', ['dairy', 'lactose']), profile({ intolerances: ['Lactose'] }))).toEqual([
      { list: 'intolerances', constraints: ['Lactose'] },
    ]);
  });

  it('step 1: mapped constraint words (milk → dairy/lactose, wheat → gluten, nuts → tree_nut/peanut)', () => {
    expect(matchConstraints(food('Yogurt drink', ['dairy']), profile({ intolerances: ['milk'] }))).toHaveLength(1);
    expect(matchConstraints(food('White bread', ['gluten']), profile({ allergies: ['Wheat'] }))).toHaveLength(1);
    expect(
      matchConstraints(food('Nuts, mixed', ['tree_nut', 'peanut']), profile({ allergies: ['nuts'] })),
    ).toHaveLength(1);
    expect(matchConstraints(food('Peanut butter', ['peanut']), profile({ allergies: ['Tree nuts'] }))).toHaveLength(1);
  });

  it('step 1: preference "Vegetarian" matches Chicken, pureed tagged poultry (AC23)', () => {
    expect(matchConstraints(food('Chicken, pureed', ['poultry']), profile({ preferences: ['Vegetarian'] }))).toEqual([
      { list: 'preferences', constraints: ['Vegetarian'] },
    ]);
    expect(matchConstraints(food('Honey toast', ['honey']), profile({ preferences: ['vegan'] }))).toHaveLength(1);
    expect(matchConstraints(food('Honey toast', ['honey']), profile({ preferences: ['vegetarian'] }))).toEqual([]);
  });

  it('step 2: the constraint itself is a tag (direct tag, spaces → underscores)', () => {
    expect(matchConstraints(food('Soda', ['carbonated']), profile({ intolerances: ['Carbonated'] }))).toHaveLength(1);
    expect(matchConstraints(food('Fish, soft', ['fish']), profile({ intolerances: ['Fish'] }))).toHaveLength(1);
    // User decision 2026-10-25 (Q2 = a): the word as typed is tried as well as its singular, so "seeds" hits `seeds`.
    expect(matchConstraints(food('Popcorn', ['seeds']), profile({ intolerances: ['seeds'] }))).toEqual([
      { list: 'intolerances', constraints: ['seeds'] },
    ]);
    expect(matchConstraints(food('Popcorn', ['seeds']), profile({ intolerances: ['seed'] }))).toEqual([]);
    expect(matchConstraints(food('Stew', ['custom:nightshade']), profile({ intolerances: ['nightshade'] }))).toEqual(
      [],
    );
  });

  it('step 3: whole-word name match — allergy "peanuts" vs user food "Peanut butter toast" with no tags (AC23)', () => {
    expect(matchConstraints(food('Peanut butter toast'), profile({ allergies: ['peanuts'] }))).toEqual([
      { list: 'allergies', constraints: ['peanuts'] },
    ]);
  });

  it('step 3: whole words only, plural food words, multi-word sequences', () => {
    expect(matchConstraints(food('Peanutbutter'), profile({ allergies: ['peanut'] }))).toEqual([]);
    expect(matchConstraints(food('Strawberries and cream'), profile({ allergies: ['strawberry'] }))).toEqual([]);
    expect(matchConstraints(food('Green beans, well-cooked'), profile({ intolerances: ['green beans'] }))).toHaveLength(
      1,
    );
    expect(matchConstraints(food('Beans and greens'), profile({ intolerances: ['green beans'] }))).toEqual([]);
    expect(matchConstraints(food('Fried onions'), profile({ intolerances: ['Onions'] }))).toHaveLength(1);
    expect(matchConstraints(food('Crème brûlée'), profile({ allergies: ['Creme'] }))).toHaveLength(1);
  });

  it('preferences ignore the name match', () => {
    expect(matchConstraints(food('Vegetarian chili'), profile({ preferences: ['vegetarian'] }))).toEqual([]);
    expect(matchConstraints(food('Kosher pickles'), profile({ preferences: ['Kosher'] }))).toEqual([]);
    expect(matchConstraints(food('Kosher pickles'), profile({ allergies: ['Kosher'] }))).toHaveLength(1);
  });

  it('a table key without a matching tag still falls through to the name match', () => {
    expect(matchConstraints(food('Milk chocolate'), profile({ intolerances: ['milk'] }))).toHaveLength(1);
  });

  it('empty profile or no match → []', () => {
    expect(matchConstraints(food('Milk', ['dairy', 'lactose']), profile({}))).toEqual([]);
    expect(
      matchConstraints(
        food('Water'),
        profile({ allergies: ['peanuts'], intolerances: ['lactose'], preferences: ['vegan'] }),
      ),
    ).toEqual([]);
    expect(matchConstraints(food('Water'), profile({ allergies: ['  ', '!!'] }))).toEqual([]);
  });

  it('groups by list in allergies → intolerances → preferences order, keeping original casing and profile order', () => {
    const milkshake = food('Milkshake', ['dairy', 'lactose', 'high_sugar']);
    expect(
      matchConstraints(
        milkshake,
        profile({ preferences: ['Vegan'], intolerances: ['Sugar', 'LACTOSE', 'gluten'], allergies: ['Dairy'] }),
      ),
    ).toEqual([
      { list: 'allergies', constraints: ['Dairy'] },
      { list: 'intolerances', constraints: ['Sugar', 'LACTOSE'] },
      { list: 'preferences', constraints: ['Vegan'] },
    ]);
  });
});
