// Spec 004 MealService.updateMeal: T22 (AC25), T26 edit part (AC31), T34 (AC43).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SEED_FOODS } from '../../domain/reference/seed-foods';
import type { Meal } from '../../domain/schemas/meal';
import type { DomainEvent } from '../events/domain-events';
import { buildDietStageEntry } from '../../test/factories/diet-stage-entry';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import type { MealDraft, MealDraftItem } from './meal-service';

const NOW = '2026-10-24T13:05:00.000Z';
let test: TestServices;
let events: DomainEvent[];

beforeEach(async () => {
  test = await createTestServices();
  await test.services.foodSeeds.ensureSeeds();
  // Pureed Oct 1–20, Full liquid from Oct 20 (current).
  await test.repos.dietStages.bulkUpsert(
    [
      buildDietStageEntry({
        id: crypto.randomUUID(),
        stageCode: 'pureed',
        startedAt: '2026-10-01T05:00:00.000Z',
        endedAt: '2026-10-20T05:00:00.000Z',
        direction: 'start',
      }),
      buildDietStageEntry({
        id: crypto.randomUUID(),
        stageCode: 'full_liquid',
        startedAt: '2026-10-20T05:00:00.000Z',
        direction: 'regress',
      }),
    ],
    { preserveTimestamps: true },
  );
  events = [];
  test.events.on('meal.saved', (e) => void events.push(e));
});

afterEach(async () => {
  await test.dispose();
});

const seed = (key: string) => {
  const row = SEED_FOODS.find((r) => r.seedKey === key);
  if (row === undefined) throw new Error(key);
  return row;
};
const fromSeed = (key: string, overrides: Partial<MealDraftItem> = {}): MealDraftItem => {
  const s = seed(key);
  return {
    foodId: s.id,
    foodName: s.name,
    preparation: s.defaultPreparation ?? 'as_is',
    quantity: s.defaultQuantity,
    unit: s.defaultUnit,
    isFluid: s.isFluidDefault,
    ...overrides,
  };
};
const toDraft = (meal: Meal, overrides: Partial<MealDraft> = {}): MealDraft => ({
  eatenAt: meal.eatenAt,
  mealType: meal.mealType,
  items: meal.items.map((item) => ({ ...item })),
  ...overrides,
});
/** Live alerts of the meal's items before and after edits (all item ids the meal ever had in the test). */
const liveAlerts = async (mealId: string) => {
  const meal = await test.db.meals.get(mealId);
  const alerts = await test.db.alerts.toArray();
  const itemIds = new Set(alerts.filter((a) => a.relatedParentId === mealId).map((a) => a.relatedId));
  return test.repos.alerts.listForMeal({
    id: mealId,
    items: [...(meal?.items ?? []), ...[...itemIds].map((id) => ({ id }))],
  });
};

async function logApple(extra: MealDraftItem[] = []) {
  return test.services.meals.logMeal({ eatenAt: NOW, mealType: 'snack', items: [fromSeed('apple_raw'), ...extra] });
}

describe('updateMeal — alert diff (T22, AC25)', () => {
  it('(a) removing the item soft-deletes its alerts', async () => {
    const { meal, alerts } = await logApple([fromSeed('water')]);
    expect(alerts).toHaveLength(1);
    const kept = meal.items.filter((i) => i.foodId === seed('water').id);
    const result = await test.services.meals.updateMeal(meal.id, toDraft(meal, { items: kept }));
    expect(result.alerts).toEqual([]);
    expect(await liveAlerts(meal.id)).toEqual([]);
    expect((await test.db.alerts.get(alerts[0]?.id ?? ''))?.deletedAt).toBe(NOW);
  });

  it('(b) an irrelevant change keeps the alert untouched, read status preserved', async () => {
    const { meal, alerts } = await logApple();
    const alert = alerts[0];
    if (!alert) throw new Error('no alert');
    await test.repos.alerts.put({ ...alert, status: 'read', readAt: NOW });
    const stored = await test.db.alerts.get(alert.id);
    test.clock.advance(60_000);
    await test.services.meals.updateMeal(
      meal.id,
      toDraft(meal, { notes: 'a bit later', items: meal.items.map((i) => ({ ...i, quantity: 2 })) }),
    );
    expect(await test.db.alerts.get(alert.id)).toEqual(stored);
    expect(await liveAlerts(meal.id)).toEqual([stored]);
  });

  it('(c) eatenAt moved into another stage with a different outcome → old soft-deleted, new unread created', async () => {
    const { meal, alerts } = await logApple();
    const old = alerts[0];
    if (!old) throw new Error('no alert');
    await test.repos.alerts.put({ ...old, status: 'read', readAt: NOW });
    test.clock.advance(60_000);
    const { alerts: after } = await test.services.meals.updateMeal(
      meal.id,
      toDraft(meal, { eatenAt: '2026-10-10T17:00:00.000Z' }),
    );
    expect((await test.db.alerts.get(old.id))?.deletedAt).toBe('2026-10-24T13:06:00.000Z');
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({
      status: 'unread',
      stageCode: 'pureed',
      dedupKey: old.dedupKey,
      messageParams: { stageName: 'Pureed' },
    });
    expect(after[0]?.id).not.toBe(old.id);
  });

  it('(c) outcome becomes typical → alert soft-deleted, none created', async () => {
    const { meal } = await test.services.meals.logMeal({
      eatenAt: NOW,
      mealType: 'snack',
      items: [fromSeed('applesauce')],
    });
    expect(await liveAlerts(meal.id)).toHaveLength(1); // Pureed food at Full liquid
    const { alerts } = await test.services.meals.updateMeal(
      meal.id,
      toDraft(meal, { eatenAt: '2026-10-10T17:00:00.000Z' }),
    );
    expect(alerts).toEqual([]);
    expect(await liveAlerts(meal.id)).toEqual([]);
  });

  it('a newly added item gets its alert; localDate is recomputed; meal.saved after commit', async () => {
    const { meal } = await test.services.meals.logMeal({ eatenAt: NOW, mealType: 'snack', items: [fromSeed('water')] });
    events.length = 0;
    const { meal: edited, alerts } = await test.services.meals.updateMeal(
      meal.id,
      toDraft(meal, { eatenAt: '2026-10-21T04:30:00.000Z', items: [...meal.items, fromSeed('banana')] }),
    );
    expect(edited.localDate).toBe('2026-10-20');
    expect(alerts.map((a) => a.messageParams?.foodName)).toEqual(['Banana']);
    expect(events).toEqual([{ type: 'meal.saved', id: meal.id, localDate: '2026-10-20' }]);
  });

  it('unknown meal → EntityNotFoundError, no event', async () => {
    const { meal } = await logApple();
    events.length = 0;
    await expect(test.services.meals.updateMeal(crypto.randomUUID(), toDraft(meal))).rejects.toMatchObject({
      name: 'EntityNotFoundError',
    });
    expect(events).toEqual([]);
  });
});

describe('updateMeal — usage counters (T26, AC31)', () => {
  it('added foods +1 (lastUsedAt = save time), removed foods −1, unchanged foods untouched', async () => {
    const { meal } = await test.services.meals.logMeal({
      eatenAt: NOW,
      mealType: 'lunch',
      items: [fromSeed('water'), fromSeed('banana')],
    });
    test.clock.advance(60_000);
    const water = meal.items.find((i) => i.foodId === seed('water').id);
    if (!water) throw new Error('no water');
    await test.services.meals.updateMeal(meal.id, toDraft(meal, { items: [water, fromSeed('rice_white')] }));
    expect(await test.repos.foods.get(seed('water').id)).toMatchObject({ useCount: 1, lastUsedAt: NOW });
    expect(await test.repos.foods.get(seed('banana').id)).toMatchObject({ useCount: 0, lastUsedAt: NOW });
    expect(await test.repos.foods.get(seed('rice_white').id)).toMatchObject({
      useCount: 1,
      lastUsedAt: '2026-10-24T13:06:00.000Z',
    });
  });

  it('useCount never goes below 0', async () => {
    const { meal } = await test.services.meals.logMeal({
      eatenAt: NOW,
      mealType: 'lunch',
      items: [fromSeed('water'), fromSeed('banana')],
    });
    const banana = await test.repos.foods.get(seed('banana').id);
    if (!banana) throw new Error('no banana');
    await test.repos.foods.put({ ...banana, useCount: 0 });
    await test.services.meals.updateMeal(
      meal.id,
      toDraft(meal, { items: meal.items.filter((i) => i.foodId === seed('water').id) }),
    );
    expect((await test.repos.foods.get(seed('banana').id))?.useCount).toBe(0);
  });
});

describe('no stored aggregates (T34, AC43)', () => {
  it('no row in any table gains a fluid* / meal-count field after logging, editing and re-editing drinks', async () => {
    const { meal } = await test.services.meals.logMeal({
      eatenAt: NOW,
      mealType: 'drink',
      items: [fromSeed('water'), fromSeed('milk')],
    });
    await test.services.meals.updateMeal(
      meal.id,
      toDraft(meal, { items: meal.items.map((i) => ({ ...i, quantity: 12 })) }),
    );
    await test.services.meals.updateMeal(meal.id, toDraft(meal, { items: meal.items.slice(0, 1) }));
    const banned = /^(fluid|mealCount|mealsCount)/;
    for (const table of test.db.tables) {
      for (const row of await table.toArray()) {
        const keys = Object.keys(row as object).filter((key) => banned.test(key));
        expect(keys, table.name).toEqual([]);
      }
    }
  });
});
