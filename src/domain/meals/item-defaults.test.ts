// Spec 004 §B3 (AC2, AC9, AC14).
import { describe, expect, it } from 'vitest';
import { buildFood } from '../../test/factories/food';
import { buildMealItem } from '../../test/factories/meal';
import { itemDefaults } from './item-defaults';

describe('itemDefaults (B3)', () => {
  it('copies the last-used preparation, quantity, unit, brand, % eaten and isFluid', () => {
    const food = buildFood({ defaultUnit: 'cup', defaultQuantity: 1, defaultPreparation: 'boiled' });
    const last = buildMealItem({
      preparation: 'other',
      preparationOther: 'Microwaved',
      quantity: 0.5,
      unit: 'tbsp',
      brand: 'Swanson',
      percentEaten: 75,
      isFluid: false,
      proteinG: 4,
      fiberG: 1,
    });
    expect(itemDefaults(food, last, { drinkMode: false })).toEqual({
      preparation: 'other',
      preparationOther: 'Microwaved',
      quantity: 0.5,
      unit: 'tbsp',
      brand: 'Swanson',
      percentEaten: 75,
      isFluid: false,
    });
  });

  it('never copies protein or fiber', () => {
    const last = buildMealItem({ proteinG: 10, fiberG: 3 });
    const result = itemDefaults(buildFood({ proteinGPerUnit: 6, fiberGPerUnit: 2 }), last, { drinkMode: false });
    expect(result).not.toHaveProperty('proteinG');
    expect(result).not.toHaveProperty('fiberG');
  });

  it('without history uses the food defaults; % eaten unset', () => {
    const food = buildFood({
      defaultUnit: 'fl_oz',
      defaultQuantity: 8,
      defaultPreparation: 'as_is',
      isFluidDefault: true,
    });
    expect(itemDefaults(food, undefined, { drinkMode: false })).toEqual({
      preparation: 'as_is',
      quantity: 8,
      unit: 'fl_oz',
      isFluid: true,
    });
  });

  it('without history: defaultQuantity ?? 1 and no preparation when the food has none', () => {
    const food = buildFood({
      defaultUnit: 'piece',
      defaultQuantity: undefined,
      defaultPreparation: undefined,
      isFluidDefault: false,
    });
    const result = itemDefaults(food, undefined, { drinkMode: false });
    expect(result).toEqual({ quantity: 1, unit: 'piece', isFluid: false });
    expect(result).not.toHaveProperty('preparation');
  });

  it("without history keeps the food's own brand", () => {
    expect(itemDefaults(buildFood({ brand: 'Swanson' }), undefined, { drinkMode: false }).brand).toBe('Swanson');
  });

  it('drink mode forces isFluid = true (AC9)', () => {
    const food = buildFood({ isFluidDefault: false });
    expect(itemDefaults(food, undefined, { drinkMode: true }).isFluid).toBe(true);
    expect(itemDefaults(food, buildMealItem({ isFluid: false }), { drinkMode: true }).isFluid).toBe(true);
    expect(itemDefaults(food, undefined, { drinkMode: false }).isFluid).toBe(false);
  });
});
