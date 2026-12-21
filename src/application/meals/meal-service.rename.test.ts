// Review 004 B-1: a food renamed (or re-branded) after a meal was logged keeps its link when that meal is edited,
// repeated or logged again — items keep their foodId unless the user changes the item's name or brand (ADR-0007).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SEED_FOODS } from '../../domain/reference/seed-foods';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import type { MealDraftItem } from './meal-service';

let test: TestServices;
const MILK = SEED_FOODS.find((r) => r.seedKey === 'milk')?.id ?? '';

beforeEach(async () => {
  test = await createTestServices();
  await test.services.foodSeeds.ensureSeeds();
});

afterEach(async () => {
  await test.dispose();
});

/** The item as the edit / repeat form loads it: the stored snapshot plus the name and brand it was loaded with. */
const loaded = (item: MealDraftItem): MealDraftItem => ({
  ...item,
  loadedName: item.foodName,
  loadedBrand: item.brand,
});

async function milkMeal() {
  return test.services.meals.logMeal({
    eatenAt: '2026-10-24T13:00:00.000Z',
    mealType: 'breakfast',
    items: [{ foodId: MILK, foodName: 'Milk', preparation: 'as_is', quantity: 1, unit: 'cup', isFluid: true }],
  });
}

describe('rename after logging (review B-1)', () => {
  it('editing the old meal keeps the renamed food: no duplicate, usage unchanged', async () => {
    const { meal } = await milkMeal();
    await test.services.foods.update(MILK, { name: 'Whole milk' });
    const foodsBefore = await test.db.foods.count();
    const { meal: edited } = await test.services.meals.updateMeal(meal.id, {
      eatenAt: meal.eatenAt,
      mealType: meal.mealType,
      notes: 'only the note changed',
      items: meal.items.map((item) => loaded({ ...item })),
    });
    expect(edited.items[0]?.foodId).toBe(MILK);
    expect(await test.db.foods.count()).toBe(foodsBefore);
    expect(await test.repos.foods.findLiveByKey('milk', '')).toBeUndefined();
    expect((await test.repos.foods.get(MILK))?.useCount).toBe(1);
  });

  it('a re-branded food stays linked too', async () => {
    const { meal } = await milkMeal();
    await test.services.foods.update(MILK, { brand: 'Horizon' });
    const { meal: edited } = await test.services.meals.updateMeal(meal.id, {
      eatenAt: meal.eatenAt,
      mealType: meal.mealType,
      items: meal.items.map((item) => loaded({ ...item })),
    });
    expect(edited.items[0]).toMatchObject({ foodId: MILK, brand: 'Horizon' });
  });

  it('repeat / log again of a pre-rename meal links the renamed food', async () => {
    const { meal } = await milkMeal();
    await test.services.foods.update(MILK, { name: 'Whole milk' });
    const { meal: copy } = await test.services.meals.logMeal({
      eatenAt: '2026-10-24T13:05:00.000Z',
      mealType: 'breakfast',
      items: meal.items.map((item) => loaded({ ...item, id: undefined })),
    });
    expect(copy.items[0]).toMatchObject({ foodId: MILK, foodName: 'Whole milk' });
    expect((await test.repos.foods.get(MILK))?.useCount).toBe(2);
  });

  it('a name the user actually changed is resolved as typed (AC15 / §B5)', async () => {
    const { meal } = await milkMeal();
    const { meal: edited } = await test.services.meals.updateMeal(meal.id, {
      eatenAt: meal.eatenAt,
      mealType: meal.mealType,
      items: meal.items.map((item) => ({ ...loaded({ ...item }), foodName: 'Oat milk' })),
    });
    const oat = await test.repos.foods.findLiveByKey('oat milk', '');
    expect(edited.items[0]?.foodId).toBe(oat?.id);
  });
});
