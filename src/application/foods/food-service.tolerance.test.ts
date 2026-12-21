// Spec 004 FoodService C8: T28 (AC33), T29 (AC34 service part), T32 service part (AC38–AC40).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SEED_FOODS } from '../../domain/reference/seed-foods';
import type { DomainEvent } from '../events/domain-events';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import { FoodInUseError, FoodNameTakenError } from './food-service';

const NOW = '2026-10-24T13:05:00.000Z';
let test: TestServices;
let events: DomainEvent[];

beforeEach(async () => {
  test = await createTestServices();
  await test.services.foodSeeds.ensureSeeds();
  events = [];
  test.events.on('food.toleranceChanged', (e) => void events.push(e));
});

afterEach(async () => {
  await test.dispose();
});

const seedId = (key: string) => {
  const row = SEED_FOODS.find((r) => r.seedKey === key);
  if (row === undefined) throw new Error(key);
  return row.id;
};
const service = () => test.services.foods;
const get = (id: string) => test.db.foods.get(id);

async function userFood(name: string, brand?: string) {
  return test.uow.run(
    ['foods', 'changes'],
    async () => (await service().resolveOrCreate(name, brand, { unit: 'piece', isFluid: false })).food,
  );
}

describe('setTolerance (T28, AC33)', () => {
  it('saves tolerance + toleranceUpdatedAt, returns the previous pair and emits after commit', async () => {
    const id = seedId('milk');
    const { previous } = await service().setTolerance(id, 'caution');
    expect(previous).toEqual({ tolerance: 'not_tried', toleranceUpdatedAt: undefined });
    expect(await get(id)).toMatchObject({ tolerance: 'caution', toleranceUpdatedAt: NOW });
    expect(events).toEqual([{ type: 'food.toleranceChanged', foodId: id }]);
  });

  it('Undo restores the previous pair exactly (absent toleranceUpdatedAt is removed again)', async () => {
    const id = seedId('milk');
    const { undo } = await service().setTolerance(id, 'caution');
    test.clock.advance(1_000);
    await undo();
    const row = await get(id);
    expect(row?.tolerance).toBe('not_tried');
    expect(row).not.toHaveProperty('toleranceUpdatedAt');
    expect(events).toHaveLength(2);
  });

  it('Undo of a second change restores the first one', async () => {
    const id = seedId('milk');
    await service().setTolerance(id, 'avoid');
    test.clock.advance(60_000);
    const { previous, undo } = await service().setTolerance(id, 'tolerated');
    expect(previous).toEqual({ tolerance: 'avoid', toleranceUpdatedAt: NOW });
    await undo();
    expect(await get(id)).toMatchObject({ tolerance: 'avoid', toleranceUpdatedAt: NOW });
  });

  it('a failed write emits nothing; unknown id rejects', async () => {
    await expect(service().setTolerance(crypto.randomUUID(), 'avoid')).rejects.toMatchObject({
      name: 'EntityNotFoundError',
    });
    expect(events).toEqual([]);
  });
});

describe('tolerance changes only through setTolerance (T29, AC34)', () => {
  it('update, favorite, hide, seeding and meal logging leave tolerance unchanged', async () => {
    const id = seedId('milk');
    await service().setTolerance(id, 'caution');
    const pair = { tolerance: 'caution', toleranceUpdatedAt: NOW };
    test.clock.advance(60_000);
    await service().update(id, { name: 'Milk, 2%', tolerance: 'tolerated' } as Parameters<
      ReturnType<typeof service>['update']
    >[1]);
    await service().setFavorite(id, true);
    await service().hide(id);
    await test.services.foodSeeds.ensureSeeds();
    await test.services.meals.logMeal({
      eatenAt: test.clock.now().toISOString(),
      mealType: 'drink',
      items: [{ foodId: id, foodName: 'Milk, 2%', preparation: 'as_is', quantity: 1, unit: 'cup', isFluid: true }],
    });
    expect(await get(id)).toMatchObject(pair);
    expect(events).toHaveLength(1);
  });
});

describe('update (T32 service part, AC38, AC39)', () => {
  it('edits fields, recomputes nameKey, clears null fields and trims text', async () => {
    const food = await userFood('Custard');
    const updated = await service().update(food.id, {
      name: '  Egg custard ',
      brand: ' Bird ',
      category: 'sweet',
      tags: ['egg', 'dairy'],
      defaultUnit: 'piece',
      defaultQuantity: 2,
      defaultPreparation: 'baked',
      proteinGPerUnit: 4,
      isFluidDefault: false,
      mlPerUnit: 100,
      earliestStage: 'soft',
    });
    expect(updated).toMatchObject({
      name: 'Egg custard',
      nameKey: 'egg custard',
      brand: 'Bird',
      mlPerUnit: 100,
      earliestStage: 'soft',
    });
    const cleared = await service().update(food.id, {
      brand: null,
      mlPerUnit: null,
      earliestStage: null,
      defaultQuantity: null,
    });
    for (const key of ['brand', 'mlPerUnit', 'earliestStage', 'defaultQuantity'])
      expect(cleared).not.toHaveProperty(key);
  });

  it('AC39: refuses a name + brand that another live food has', async () => {
    const custard = await userFood('Custard');
    await userFood('Pudding, smooth', 'Jell-O');
    await expect(service().update(custard.id, { name: 'Pudding, smooth' })).rejects.toBeInstanceOf(FoodNameTakenError);
    await expect(service().update(custard.id, { name: 'pudding smooth', brand: 'JELL-O' })).rejects.toMatchObject({
      foodName: 'pudding smooth',
    });
    expect((await get(custard.id))?.name).toBe('Custard');
    // Renaming to its own name (different casing) or a name only a deleted food has is fine.
    await expect(service().update(custard.id, { name: 'CUSTARD' })).resolves.toMatchObject({ name: 'CUSTARD' });
  });

  it('schema rules apply (mlPerUnit only for count default units)', async () => {
    const food = await userFood('Custard');
    await expect(service().update(food.id, { defaultUnit: 'cup', mlPerUnit: 50 })).rejects.toThrow();
  });
});

describe('deleteIfUnused (T32 service part, AC40)', () => {
  it('soft-deletes an unused food; Undo restores it', async () => {
    const food = await userFood('Custard');
    const { undo } = await service().deleteIfUnused(food.id);
    expect((await get(food.id))?.deletedAt).toBe(NOW);
    await undo();
    expect((await get(food.id))?.deletedAt).toBeUndefined();
  });

  it('refuses when useCount > 0', async () => {
    const food = await userFood('Custard');
    await test.repos.foods.put({ ...food, useCount: 1 });
    await expect(service().deleteIfUnused(food.id)).rejects.toBeInstanceOf(FoodInUseError);
  });

  it('refuses when only a deleted meal references it (useCount back to 0)', async () => {
    const { meal } = await test.services.meals.logMeal({
      eatenAt: NOW,
      mealType: 'snack',
      items: [{ foodName: 'Custard', preparation: 'baked', quantity: 1, unit: 'piece', isFluid: false }],
    });
    await test.services.meals.deleteMeal(meal.id);
    const food = await test.repos.foods.findLiveByKey('custard', '');
    expect(food?.useCount).toBe(0);
    await expect(service().deleteIfUnused(food?.id ?? '')).rejects.toBeInstanceOf(FoodInUseError);
    expect((await get(food?.id ?? ''))?.deletedAt).toBeUndefined();
  });
});
