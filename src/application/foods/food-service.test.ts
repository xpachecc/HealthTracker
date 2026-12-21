// Spec 004 T8 (service part), T16 (AC15), AC5, AC7, AC29, AC30: food resolution, favorites, hide.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { NewFoodFallback } from './food-service';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';

let test: TestServices;
const T0 = '2026-10-24T13:05:00.000Z';

beforeEach(async () => {
  test = await createTestServices();
});

afterEach(async () => {
  await test.dispose();
});

const service = () => test.services.foods;
const resolve = (name: string, brand?: string, fallback: NewFoodFallback = { unit: 'cup', isFluid: false }) =>
  test.uow.run(['foods', 'changes'], () => service().resolveOrCreate(name, brand, fallback));

async function broth() {
  return test.repos.foods.put({
    id: '9a3e5c1d-2b4f-4c6a-8e7d-0f1a2b3c4d5e',
    name: 'Chicken broth, clear',
    nameKey: 'chicken broth clear',
    category: 'broth_soup',
    tags: ['poultry'],
    defaultUnit: 'cup',
    defaultQuantity: 1,
    defaultPreparation: 'boiled',
    isFluidDefault: true,
    earliestStage: 'clear_liquid',
    tolerance: 'caution',
    isFavorite: true,
    useCount: 4,
    proteinGPerUnit: 2,
  });
}

describe('FoodService.resolveOrCreate (B5)', () => {
  it('AC5: no match → creates a not-tried food without earliestStage or seedKey, from the item values', async () => {
    const { food, created } = await resolve('  custard ', undefined, { unit: 'tbsp', isFluid: false });
    expect(created).toBe(true);
    expect(food).toMatchObject({
      name: 'custard',
      nameKey: 'custard',
      tags: [],
      defaultUnit: 'tbsp',
      isFluidDefault: false,
      tolerance: 'not_tried',
      isFavorite: false,
      useCount: 0,
    });
    for (const key of ['earliestStage', 'seedKey', 'brand', 'category']) expect(food).not.toHaveProperty(key);
    expect(await test.db.foods.count()).toBe(1);
  });

  it('T8 / AC7: an exact nameKey match is reused — no duplicate (case, punctuation, diacritics)', async () => {
    const existing = await broth();
    for (const typed of ['Chicken Broth, clear', 'chicken broth clear', 'CHICKEN BROTH — CLEAR']) {
      expect(await resolve(typed)).toEqual({ food: existing, created: false });
    }
    expect(await test.db.foods.count()).toBe(1);
  });

  it('T16 / AC15: a new brand creates a branded food copying the unbranded template fields', async () => {
    await broth();
    const { food, created } = await resolve('Chicken broth, clear', ' Swanson ', { unit: 'fl_oz', isFluid: false });
    expect(created).toBe(true);
    expect(food).toMatchObject({
      name: 'Chicken broth, clear',
      nameKey: 'chicken broth clear',
      brand: 'Swanson',
      category: 'broth_soup',
      tags: ['poultry'],
      defaultUnit: 'cup',
      isFluidDefault: true,
      earliestStage: 'clear_liquid',
      tolerance: 'not_tried',
      isFavorite: false,
      useCount: 0,
    });
    for (const key of ['defaultQuantity', 'defaultPreparation', 'proteinGPerUnit', 'seedKey'])
      expect(food).not.toHaveProperty(key);
  });

  it('T16: an existing branded food is reused (brand compared normalized)', async () => {
    await broth();
    const first = await resolve('Chicken broth, clear', 'Swanson');
    const again = await resolve('chicken broth clear', 'SWANSON');
    expect(again).toEqual({ food: first.food, created: false });
    expect(await test.db.foods.count()).toBe(2);
  });

  it('a blank brand means no brand', async () => {
    const existing = await broth();
    expect((await resolve('Chicken broth, clear', '   ')).food.id).toBe(existing.id);
  });

  it('AC30: re-adding a hidden food by its exact name reuses it and clears hiddenAt', async () => {
    const existing = await broth();
    await service().hide(existing.id);
    const { food, created } = await resolve('Chicken broth, clear');
    expect(created).toBe(false);
    expect(food.id).toBe(existing.id);
    expect(food).not.toHaveProperty('hiddenAt');
    expect((await test.repos.foods.get(existing.id))?.hiddenAt).toBeUndefined();
  });

  it('a deleted food is not matched (a new one is created)', async () => {
    const existing = await broth();
    await test.repos.foods.softDelete(existing.id);
    const { food, created } = await resolve('Chicken broth, clear');
    expect(created).toBe(true);
    expect(food.id).not.toBe(existing.id);
  });
});

describe('FoodService.setFavorite / hide (AC29, AC30)', () => {
  it('stars and un-stars', async () => {
    const { id } = await broth();
    expect((await service().setFavorite(id, false)).isFavorite).toBe(false);
    expect((await service().setFavorite(id, true)).isFavorite).toBe(true);
    expect(await test.repos.foods.listFavorites()).toHaveLength(1);
  });

  it('hide sets hiddenAt = now; the food leaves recents, favorites and search', async () => {
    const food = await broth();
    await test.repos.foods.put({ ...food, lastUsedAt: T0 });
    const hidden = await service().hide(food.id);
    expect(hidden.hiddenAt).toBe(T0);
    expect(await test.repos.foods.listRecent(12)).toEqual([]);
    expect(await test.repos.foods.listFavorites()).toEqual([]);
    expect(await test.repos.foods.listAllLive()).toEqual([]);
  });

  it('never changes tolerance', async () => {
    const { id } = await broth();
    await service().setFavorite(id, false);
    await service().hide(id);
    expect((await test.repos.foods.get(id))?.tolerance).toBe('caution');
  });

  it('unknown id → EntityNotFoundError', async () => {
    await expect(service().hide('00000000-0000-4000-8000-000000000999')).rejects.toMatchObject({
      name: 'EntityNotFoundError',
    });
  });
});
