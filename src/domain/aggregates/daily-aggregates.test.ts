// Spec 004 T33 (AC41, AC42), AC14 (derived protein), AC43 (nothing stored).
import { describe, expect, it } from 'vitest';
import { buildFood } from '../../test/factories/food';
import { buildMeal, buildMealItem } from '../../test/factories/meal';
import { MealSchema } from '../schemas/meal';
import {
  buildDailyAggregate,
  derivedNutrientG,
  displayFlOz,
  displayMl,
  effectiveFluidMl,
  fluidAutoMl,
  itemFluidMl,
  mealsCount,
  nutrientG,
} from './daily-aggregates';

const DAY = '2026-10-24';
let n = 0;
const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const item = (overrides: Parameters<typeof buildMealItem>[0] = {}) => buildMealItem({ id: id(), ...overrides });
const meal = (
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'drink',
  items = [item()],
  extra: Parameters<typeof buildMeal>[0] = {},
) => buildMeal({ id: id(), mealType, items, localDate: DAY, ...extra });

describe('itemFluidMl (T33)', () => {
  it('converts every volume unit', () => {
    expect(itemFluidMl({ isFluid: true, quantity: 1, unit: 'cup' }).ml).toBe(240);
    expect(itemFluidMl({ isFluid: true, quantity: 2, unit: 'tbsp' }).ml).toBe(30);
    expect(itemFluidMl({ isFluid: true, quantity: 2, unit: 'tsp' }).ml).toBe(10);
    expect(itemFluidMl({ isFluid: true, quantity: 8, unit: 'fl_oz' }).ml).toBeCloseTo(236.588, 3);
    expect(itemFluidMl({ isFluid: true, quantity: 330, unit: 'ml' }).ml).toBe(330);
  });

  it('non-fluid items contribute 0 and are not flagged', () => {
    expect(itemFluidMl({ isFluid: false, quantity: 1, unit: 'cup' })).toEqual({ ml: 0, notCounted: false });
    expect(itemFluidMl({ isFluid: false, quantity: 1, unit: 'piece' })).toEqual({ ml: 0, notCounted: false });
  });

  it('count units use mlPerUnit, else 0 + notCounted', () => {
    expect(itemFluidMl({ isFluid: true, quantity: 2, unit: 'piece', mlPerUnit: 60 })).toEqual({
      ml: 120,
      notCounted: false,
    });
    expect(itemFluidMl({ isFluid: true, quantity: 5, unit: 'sips', mlPerUnit: 15 }).ml).toBe(75);
    for (const unit of ['piece', 'serving', 'bites', 'sips'] as const) {
      expect(itemFluidMl({ isFluid: true, quantity: 1, unit })).toEqual({ ml: 0, notCounted: true });
    }
  });

  it('oz and g are mass: 0 + notCounted', () => {
    expect(itemFluidMl({ isFluid: true, quantity: 8, unit: 'oz' })).toEqual({ ml: 0, notCounted: true });
    expect(itemFluidMl({ isFluid: true, quantity: 100, unit: 'g' })).toEqual({ ml: 0, notCounted: true });
  });

  it('AC42: Water 8 fl oz, ½ eaten → 118 ml (8 × 29.5735 × 0.5)', () => {
    const { ml } = itemFluidMl({ isFluid: true, quantity: 8, unit: 'fl_oz', percentEaten: 50 });
    expect(ml).toBeCloseTo(118.294, 3);
    expect(Math.round(ml)).toBe(118);
  });

  it('AC42: Ice pop 1 piece without mlPerUnit → 0 ml, not counted', () => {
    expect(itemFluidMl({ isFluid: true, quantity: 1, unit: 'piece' })).toEqual({ ml: 0, notCounted: true });
  });

  it('applies percentEaten (absent = 100, 0 = nothing)', () => {
    expect(itemFluidMl({ isFluid: true, quantity: 1, unit: 'cup', percentEaten: 25 }).ml).toBe(60);
    expect(itemFluidMl({ isFluid: true, quantity: 1, unit: 'cup', percentEaten: 0 }).ml).toBe(0);
    expect(itemFluidMl({ isFluid: true, quantity: 2, unit: 'piece', mlPerUnit: 60, percentEaten: 75 }).ml).toBe(90);
  });
});

describe('mealsCount (T33, AC41)', () => {
  it('AC41: Breakfast, Snack, Lunch and two Drinks → 3', () => {
    const meals = [meal('breakfast'), meal('snack'), meal('lunch'), meal('drink'), meal('drink')];
    expect(mealsCount(meals, DAY)).toBe(3);
  });

  it('excludes deleted meals, other days and meals whose items were all 0 % eaten', () => {
    const meals = [
      meal('lunch', [item({ percentEaten: 0 })]),
      meal('dinner', [item({ percentEaten: 0 }), item({ percentEaten: 25 })]),
      meal('breakfast', [item()], { deletedAt: '2026-10-24T20:00:00.000Z' }),
      meal('snack', [item()], { localDate: '2026-10-23' }),
    ];
    expect(mealsCount(meals, DAY)).toBe(1);
    expect(mealsCount([], DAY)).toBe(0);
  });
});

describe('fluidAutoMl (T33, AC41)', () => {
  it('sums fluid items of all live meals that day and counts contributing items', () => {
    const iceA = item({ unit: 'piece', quantity: 1, isFluid: true, foodName: 'Ice pop' });
    const meals = [
      meal('drink', [item({ unit: 'fl_oz', quantity: 8, isFluid: true, percentEaten: 50 })]),
      meal('drink', [item({ unit: 'cup', quantity: 1, isFluid: true }), iceA]),
      meal('lunch', [
        item({ unit: 'cup', quantity: 1, isFluid: true }),
        item({ unit: 'g', quantity: 100, isFluid: false }),
      ]),
      meal('snack', [item({ unit: 'piece', quantity: 1, isFluid: true, mlPerUnit: 60 })]),
      meal('drink', [item({ unit: 'cup', quantity: 1, isFluid: true })], { deletedAt: '2026-10-24T20:00:00.000Z' }),
      meal('drink', [item({ unit: 'cup', quantity: 1, isFluid: true })], { localDate: '2026-10-25' }),
    ];
    const sum = fluidAutoMl(meals, DAY);
    expect(sum.ml).toBeCloseTo(118.294 + 240 + 240 + 60, 3);
    expect(sum.contributingItems).toBe(4);
    expect(sum.notCountedItems).toEqual([{ mealId: meals[1]?.id, itemId: iceA.id }]);
  });

  it('empty day → 0 from 0 drinks', () => {
    expect(fluidAutoMl([], DAY)).toEqual({ ml: 0, contributingItems: 0, notCountedItems: [] });
  });
});

describe('protein / fiber (AC14)', () => {
  const FOOD = '9a3e5c1d-2b4f-4c6a-8e7d-0f1a2b3c4d5e';
  const foods = new Map([
    [FOOD, buildFood({ id: FOOD, defaultUnit: 'piece', proteinGPerUnit: 6, fiberGPerUnit: 1.5 })],
  ]);

  it('derives 2 × 6 = 12 g when blank and the unit equals the food default; an override of 10 wins', () => {
    const derived = meal('breakfast', [item({ foodId: FOOD, unit: 'piece', quantity: 2 })]);
    expect(derivedNutrientG({ unit: 'piece', quantity: 2 }, foods.get(FOOD), 'protein')).toBe(12);
    expect(nutrientG([derived], DAY, foods, 'protein')).toBe(12);
    const manual = meal('breakfast', [item({ foodId: FOOD, unit: 'piece', quantity: 2, proteinG: 10 })]);
    expect(nutrientG([manual], DAY, foods, 'protein')).toBe(10);
  });

  it('derived is 0 when the unit differs from the default unit or the food is unknown', () => {
    expect(nutrientG([meal('lunch', [item({ foodId: FOOD, unit: 'cup', quantity: 2 })])], DAY, foods, 'protein')).toBe(
      0,
    );
    expect(nutrientG([meal('lunch', [item({ unit: 'cup' })])], DAY, new Map(), 'protein')).toBe(0);
  });

  it('scales by percentEaten and handles fiber the same way', () => {
    const m = meal('lunch', [item({ foodId: FOOD, unit: 'piece', quantity: 2, percentEaten: 50 })]);
    expect(nutrientG([m], DAY, foods, 'protein')).toBe(6);
    expect(nutrientG([m], DAY, foods, 'fiber')).toBe(1.5);
    const over = meal('lunch', [item({ foodId: FOOD, unit: 'piece', quantity: 2, fiberG: 4, percentEaten: 25 })]);
    expect(nutrientG([over], DAY, foods, 'fiber')).toBe(1);
  });
});

describe('buildDailyAggregate', () => {
  it('combines the numbers and prefers a live fluid override', () => {
    const meals = [
      meal('lunch', [item({ unit: 'cup', quantity: 1, isFluid: true })]),
      meal('drink', [item({ unit: 'ml', quantity: 250, isFluid: true })]),
    ];
    const auto = buildDailyAggregate(DAY, meals, new Map());
    expect(auto).toMatchObject({
      localDate: DAY,
      mealsCount: 1,
      fluidAutoMl: 490,
      fluidContributingItems: 2,
      fluidMl: 490,
      proteinG: 0,
      fiberG: 0,
    });
    expect(buildDailyAggregate(DAY, meals, new Map(), { fluidMlOverride: 1500 }).fluidMl).toBe(1500);
    expect(
      buildDailyAggregate(DAY, meals, new Map(), { fluidMlOverride: 1500, deletedAt: '2026-10-24T22:00:00.000Z' })
        .fluidMl,
    ).toBe(490);
    expect(buildDailyAggregate(DAY, meals, new Map(), {}).fluidMl).toBe(490);
  });

  it('AC43: reflects edits/deletes on read; Meal rows carry no stored aggregate fields', () => {
    const drink = meal('drink', [item({ unit: 'cup', quantity: 1, isFluid: true })]);
    expect(buildDailyAggregate(DAY, [drink], new Map()).fluidAutoMl).toBe(240);
    const edited = { ...drink, items: [{ ...drink.items[0], quantity: 2 }] } as typeof drink;
    expect(buildDailyAggregate(DAY, [edited], new Map()).fluidAutoMl).toBe(480);
    expect(buildDailyAggregate(DAY, [{ ...drink, deletedAt: '2026-10-24T20:00:00.000Z' }], new Map()).fluidAutoMl).toBe(
      0,
    );
    for (const key of ['fluidMl', 'fluidAutoMl', 'mealCount', 'mealsCount']) {
      expect(MealSchema.safeParse({ ...drink, [key]: 1 }).success, key).toBe(false);
    }
  });
});

describe('effectiveFluidMl (spec 006 B6, T18/T19/T20 unit parts)', () => {
  // Spec 004 B11 style fixture: 5 fluid items across the day totalling 900 ml.
  const fiveDrinks = () => [
    meal('breakfast', [item({ unit: 'cup', quantity: 1, isFluid: true }), item({ unit: 'g', quantity: 50 })]),
    meal('drink', [item({ unit: 'ml', quantity: 320, isFluid: true })]),
    meal('lunch', [item({ unit: 'tbsp', quantity: 4, isFluid: true })]),
    meal('drink', [item({ unit: 'ml', quantity: 300, isFluid: true, percentEaten: 50 })]),
    meal('snack', [item({ unit: 'piece', quantity: 2, isFluid: true, mlPerUnit: 65 })]),
  ];

  it('T18: no check-in or no override → the auto-sum (900 ml from 5 drinks)', () => {
    const auto = fluidAutoMl(fiveDrinks(), DAY);
    expect(auto.ml).toBe(900);
    expect(auto.contributingItems).toBe(5);
    expect(effectiveFluidMl(auto.ml, undefined)).toBe(900);
    expect(effectiveFluidMl(auto.ml, {})).toBe(900);
  });

  it('T19: an override wins while the auto figure is still reported', () => {
    const meals = fiveDrinks();
    expect(effectiveFluidMl(fluidAutoMl(meals, DAY).ml, { fluidMlOverride: 1200 })).toBe(1200);
    expect(effectiveFluidMl(900, { fluidMlOverride: 0 })).toBe(0);
    const aggregate = buildDailyAggregate(DAY, meals, new Map(), { fluidMlOverride: 1200 });
    expect(aggregate).toMatchObject({ fluidMl: 1200, fluidAutoMl: 900 });
  });

  it('T20: a later drink changes only the auto figure while the override stays effective', () => {
    const meals = [...fiveDrinks(), meal('drink', [item({ unit: 'ml', quantity: 250, isFluid: true })])];
    const aggregate = buildDailyAggregate(DAY, meals, new Map(), { fluidMlOverride: 1200 });
    expect(aggregate).toMatchObject({ fluidMl: 1200, fluidAutoMl: 1150 });
  });

  it('a soft-deleted check-in has no override', () => {
    expect(effectiveFluidMl(900, { fluidMlOverride: 1200, deletedAt: '2026-10-24T22:00:00.000Z' })).toBe(900);
  });
});

describe('display rounding (separate from computation)', () => {
  it('ml to the nearest 10 ml, fl oz to the nearest 0.5', () => {
    expect(displayMl(118.294)).toBe(120);
    expect(displayMl(114.9)).toBe(110);
    expect(displayMl(0)).toBe(0);
    expect(displayFlOz(236.588)).toBe(8);
    expect(displayFlOz(118.294)).toBe(4);
    expect(displayFlOz(250)).toBe(8.5);
  });
});
