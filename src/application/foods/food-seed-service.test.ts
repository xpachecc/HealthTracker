// Spec 004 T37 (DM-004-7, AC34 seed part): seeding inserts fixed ids, is idempotent, preserves user edits on a seed bump,
// never resurrects deleted seeds and never touches tolerance/favorite/hidden/usage.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { normalizeName } from '../../domain/foods/normalize';
import { SEED_FOODS, SEED_VERSION, type SeedFood } from '../../domain/reference/seed-foods';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import { FoodSeedService, type SeedCatalog } from './food-seed-service';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices();
});

afterEach(async () => {
  await test.dispose();
});

const seed = (key: string) => SEED_FOODS.find((row) => row.seedKey === key) as SeedFood;
const foodChanges = async () => (await test.db.changes.toArray()).filter((c) => c.entity === 'foods');

/** v2 catalog: water renamed, ice pop gains a category change; v1 values recorded as previous. */
function bumpedCatalog(): SeedCatalog {
  const water = seed('water');
  const icePop = seed('ice_pop');
  const milk = seed('milk');
  const rows = SEED_FOODS.map((row) => {
    if (row.seedKey === 'water') return { ...row, name: 'Water, plain', defaultQuantity: 12 };
    if (row.seedKey === 'ice_pop') return { ...row, category: 'beverage' as const };
    if (row.seedKey === 'milk') return { ...row, earliestStage: 'pureed' as const, tags: ['dairy' as const] };
    return row;
  });
  return {
    version: 2,
    rows,
    previous: {
      1: {
        water: { name: water.name, defaultQuantity: water.defaultQuantity },
        ice_pop: { category: icePop.category },
        milk: { earliestStage: milk.earliestStage, tags: milk.tags },
      },
    },
  };
}

describe('FoodSeedService.ensureSeeds (T37)', () => {
  it('fresh install: inserts the 52 seed rows with their fixed ids and sets meta.seedVersion', async () => {
    expect(await test.services.foodSeeds.ensureSeeds()).toEqual({ inserted: 52, updated: 0 });
    const rows = await test.db.foods.toArray();
    expect(rows).toHaveLength(52);
    for (const s of SEED_FOODS) {
      const row = rows.find((r) => r.id === s.id);
      expect(row, s.seedKey).toMatchObject({
        seedKey: s.seedKey,
        name: s.name,
        nameKey: normalizeName(s.name),
        tolerance: 'not_tried',
        isFavorite: false,
        useCount: 0,
        earliestStage: s.earliestStage,
      });
      expect(row).not.toHaveProperty('proteinGPerUnit');
    }
    expect(await test.repos.meta.get('seedVersion')).toBe(SEED_VERSION);
    expect(await foodChanges()).toHaveLength(52);
  });

  it('second run is idempotent (no writes)', async () => {
    await test.services.foodSeeds.ensureSeeds();
    expect(await test.services.foodSeeds.ensureSeeds()).toEqual({ inserted: 0, updated: 0 });
    expect(await foodChanges()).toHaveLength(52);
  });

  it('re-inserts a missing seed row (e.g. after a replace import) but never resurrects a deleted one', async () => {
    await test.services.foodSeeds.ensureSeeds();
    await test.repos.foods.softDelete(seed('popcorn').id);
    await test.db.foods.delete(seed('banana').id); // simulates a replace import without that row
    expect(await test.services.foodSeeds.ensureSeeds()).toEqual({ inserted: 1, updated: 0 });
    expect((await test.db.foods.get(seed('popcorn').id))?.deletedAt).toBeDefined();
    expect(await test.repos.foods.get(seed('banana').id)).toBeDefined();
  });

  it('seed bump: overwrites only fields still equal to the previous seed value; user edits win', async () => {
    await test.services.foodSeeds.ensureSeeds();
    // The user renamed Water and edited milk's stage, but not its tags.
    const water = await test.repos.foods.get(seed('water').id);
    if (!water) throw new Error('missing water');
    await test.repos.foods.put({ ...water, name: 'Tap water', nameKey: 'tap water' });
    const milk = await test.repos.foods.get(seed('milk').id);
    if (!milk) throw new Error('missing milk');
    await test.repos.foods.put({ ...milk, earliestStage: 'soft' });

    const bumped = new FoodSeedService({
      foods: test.repos.foods,
      meta: test.repos.meta,
      uow: test.uow,
      catalog: bumpedCatalog(),
    });
    expect(await bumped.ensureSeeds()).toEqual({ inserted: 0, updated: 3 });

    expect(await test.repos.foods.get(seed('water').id)).toMatchObject({
      name: 'Tap water',
      nameKey: 'tap water',
      defaultQuantity: 12,
    });
    expect((await test.repos.foods.get(seed('ice_pop').id))?.category).toBe('beverage');
    expect(await test.repos.foods.get(seed('milk').id)).toMatchObject({ earliestStage: 'soft', tags: ['dairy'] });
    expect(await test.repos.meta.get('seedVersion')).toBe(2);
    expect(await bumped.ensureSeeds()).toEqual({ inserted: 0, updated: 0 });
  });

  it('a seed bump renaming a seed recomputes nameKey', async () => {
    await test.services.foodSeeds.ensureSeeds();
    const bumped = new FoodSeedService({
      foods: test.repos.foods,
      meta: test.repos.meta,
      uow: test.uow,
      catalog: bumpedCatalog(),
    });
    await bumped.ensureSeeds();
    expect(await test.repos.foods.get(seed('water').id)).toMatchObject({
      name: 'Water, plain',
      nameKey: 'water plain',
    });
  });

  it('never touches tolerance, favorite, hidden or usage fields, and skips deleted rows on a bump (AC34)', async () => {
    await test.services.foodSeeds.ensureSeeds();
    const icePop = await test.repos.foods.get(seed('ice_pop').id);
    if (!icePop) throw new Error('missing ice pop');
    const userState = {
      tolerance: 'caution' as const,
      toleranceUpdatedAt: '2026-10-20T10:00:00.000Z',
      isFavorite: true,
      hiddenAt: '2026-10-21T10:00:00.000Z',
      useCount: 7,
      lastUsedAt: '2026-10-22T10:00:00.000Z',
    };
    await test.repos.foods.put({ ...icePop, ...userState });
    await test.repos.foods.softDelete(seed('water').id);

    const bumped = new FoodSeedService({
      foods: test.repos.foods,
      meta: test.repos.meta,
      uow: test.uow,
      catalog: bumpedCatalog(),
    });
    await bumped.ensureSeeds();
    expect(await test.repos.foods.get(seed('ice_pop').id)).toMatchObject({ ...userState, category: 'beverage' });
    expect(await test.db.foods.get(seed('water').id)).toMatchObject({ name: 'Water', defaultQuantity: 8 });
  });

  it('a failed write leaves nothing (one transaction)', async () => {
    const failing = new FoodSeedService({
      foods: test.repos.foods,
      meta: test.repos.meta,
      uow: test.uow,
      catalog: { version: 1, rows: [...SEED_FOODS.slice(0, 3), { ...seed('milk'), id: 'not-a-uuid' }], previous: {} },
    });
    await expect(failing.ensureSeeds()).rejects.toThrow();
    expect(await test.db.foods.count()).toBe(0);
    expect(await test.repos.meta.get('seedVersion')).toBeUndefined();
  });
});

describe('user food created before the seeds (review S-2, user decision 2026-10-26)', () => {
  it('skips the seed while a live user food has the same nameKey and no brand; the user food is untouched', async () => {
    const own = await test.uow.run(
      ['foods', 'changes'],
      async () => (await test.services.foods.resolveOrCreate('Water', undefined, { unit: 'cup', isFluid: true })).food,
    );
    expect(await test.services.foodSeeds.ensureSeeds()).toEqual({ inserted: 51, updated: 0 });
    expect(await test.repos.foods.get(seed('water').id)).toBeUndefined();
    expect(await test.repos.foods.get(own.id)).toEqual(own);
    expect((await test.repos.foods.listAllLive()).filter((f) => f.nameKey === 'water')).toHaveLength(1);
  });

  it('a branded user food does not block the seed; a deleted user food no longer blocks it', async () => {
    const branded = await test.uow.run(
      ['foods', 'changes'],
      async () => (await test.services.foods.resolveOrCreate('Milk', 'Horizon', { unit: 'cup', isFluid: true })).food,
    );
    const own = await test.uow.run(
      ['foods', 'changes'],
      async () =>
        (await test.services.foods.resolveOrCreate('Banana', undefined, { unit: 'piece', isFluid: false })).food,
    );
    await test.services.foodSeeds.ensureSeeds();
    expect(await test.repos.foods.get(seed('milk').id)).toBeDefined();
    expect(await test.repos.foods.get(seed('banana').id)).toBeUndefined();
    void branded;
    await test.repos.foods.softDelete(own.id);
    expect(await test.services.foodSeeds.ensureSeeds()).toEqual({ inserted: 1, updated: 0 });
    expect(await test.repos.foods.get(seed('banana').id)).toBeDefined();
  });
});

describe('meals.ensureSeeds reconcile job', () => {
  it('runs on app.started and import.completed', async () => {
    await test.reconciler.run('app.started');
    expect(await test.db.foods.count()).toBe(52);
    await test.db.foods.delete(seed('water').id);
    test.events.emit({ type: 'import.completed', mode: 'replace' });
    await test.reconciler.run('import.completed');
    expect(await test.repos.foods.get(seed('water').id)).toBeDefined();
  });

  it('does not run on day.rolledOver', async () => {
    await test.reconciler.run('day.rolledOver');
    expect(await test.db.foods.count()).toBe(0);
  });
});
