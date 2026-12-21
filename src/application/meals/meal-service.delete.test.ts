// Spec 004 MealService.deleteMeal / restoreMeal: T23 (AC26), T26 delete/restore part (AC31), T24 (AC27).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SEED_FOODS } from '../../domain/reference/seed-foods';
import type { DomainEvent } from '../events/domain-events';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import type { MealDraftItem } from './meal-service';

const NOW = '2026-10-24T13:05:00.000Z';
let test: TestServices;
let events: DomainEvent[];

beforeEach(async () => {
  test = await createTestServices();
  await test.services.foodSeeds.ensureSeeds();
  await test.services.dietStages.setInitialStage('full_liquid', '2026-10-20');
  await test.services.profile.update({ allergies: [], intolerances: ['lactose'], preferences: [] });
  events = [];
  for (const type of ['meal.saved', 'meal.deleted', 'meal.restored'] as const)
    test.events.on(type, (e) => void events.push(e));
});

afterEach(async () => {
  await test.dispose();
});

const seed = (key: string) => {
  const row = SEED_FOODS.find((r) => r.seedKey === key);
  if (row === undefined) throw new Error(key);
  return row;
};
const fromSeed = (key: string): MealDraftItem => {
  const s = seed(key);
  return {
    foodId: s.id,
    foodName: s.name,
    preparation: s.defaultPreparation ?? 'as_is',
    quantity: s.defaultQuantity,
    unit: s.defaultUnit,
    isFluid: s.isFluidDefault,
  };
};
const changesFor = async (entity: string, ids: string[]) =>
  (await test.db.changes.toArray())
    .filter((c) => c.entity === entity && ids.includes(c.entityId))
    .map((c) => [c.entityId, c.op]);

async function mealWithAlerts() {
  // Apple → stage note; milk at Full liquid → typical, lactose → constraint note.
  return test.services.meals.logMeal({
    eatenAt: NOW,
    mealType: 'snack',
    items: [fromSeed('apple_raw'), fromSeed('milk'), fromSeed('milk')],
  });
}

describe('deleteMeal / restoreMeal (T23, AC26)', () => {
  it('soft-deletes the meal and its alerts with one deletedAt; Undo restores both', async () => {
    const { meal, alerts } = await mealWithAlerts();
    expect(alerts).toHaveLength(3);
    events.length = 0;
    test.clock.advance(5_000);
    await test.services.meals.deleteMeal(meal.id);

    const deletedAt = '2026-10-24T13:05:05.000Z';
    expect((await test.db.meals.get(meal.id))?.deletedAt).toBe(deletedAt);
    for (const a of alerts) expect((await test.db.alerts.get(a.id))?.deletedAt).toBe(deletedAt);
    expect(await test.repos.meals.listByLocalDate('2026-10-24')).toEqual([]);
    expect(await test.repos.alerts.listUnread()).toEqual([]);
    expect(events).toEqual([{ type: 'meal.deleted', id: meal.id, localDate: '2026-10-24' }]);

    test.clock.advance(5_000);
    await test.services.meals.restoreMeal(meal.id);
    expect((await test.repos.meals.get(meal.id))?.deletedAt).toBeUndefined();
    expect((await test.repos.alerts.listForMeal(meal)).map((a) => a.id).sort()).toEqual(
      alerts.map((a) => a.id).sort(),
    );
    expect(events.at(-1)).toEqual({ type: 'meal.restored', id: meal.id, localDate: '2026-10-24' });
  });

  it('writes one delete and one restore change row per row', async () => {
    const { meal, alerts } = await mealWithAlerts();
    await test.services.meals.deleteMeal(meal.id);
    await test.services.meals.restoreMeal(meal.id);
    expect((await changesFor('meals', [meal.id])).map(([, op]) => op)).toEqual(['put', 'delete', 'restore']);
    for (const a of alerts)
      expect((await changesFor('alerts', [a.id])).map(([, op]) => op)).toEqual(['put', 'delete', 'restore']);
  });

  it('restore brings back only the alerts deleted with the meal, not ones removed earlier by an edit', async () => {
    const { meal, alerts } = await mealWithAlerts();
    const appleAlert = alerts.find((a) => a.messageParams?.foodName === 'Apple, raw with skin');
    test.clock.advance(1_000);
    await test.services.meals.updateMeal(meal.id, {
      eatenAt: meal.eatenAt,
      mealType: meal.mealType,
      items: meal.items.filter((i) => i.foodId !== seed('apple_raw').id),
    });
    test.clock.advance(1_000);
    await test.services.meals.deleteMeal(meal.id);
    await test.services.meals.restoreMeal(meal.id);
    const live = (await test.repos.alerts.listForMeal(meal)).map((a) => a.id);
    expect(live).not.toContain(appleAlert?.id);
    expect(live).toHaveLength(2);
  });

  it('a single transaction: a failure leaves meal and alerts live', async () => {
    const { meal, alerts } = await mealWithAlerts();
    const proto = Object.getPrototypeOf(test.db.alerts) as { put: (...args: unknown[]) => Promise<unknown> };
    const original = proto.put;
    proto.put = function (this: { name?: string }, ...args: unknown[]) {
      if (this.name === 'alerts') return Promise.reject(new Error('injected'));
      return original.apply(this, args);
    };
    try {
      await expect(test.services.meals.deleteMeal(meal.id)).rejects.toThrow('injected');
    } finally {
      proto.put = original;
    }
    expect((await test.db.meals.get(meal.id))?.deletedAt).toBeUndefined();
    for (const a of alerts) expect((await test.db.alerts.get(a.id))?.deletedAt).toBeUndefined();
    expect(events.filter((e) => e.type === 'meal.deleted')).toEqual([]);
  });

  it('restore of a live meal is a no-op; unknown ids reject', async () => {
    const { meal } = await mealWithAlerts();
    events.length = 0;
    await test.services.meals.restoreMeal(meal.id);
    expect(events).toEqual([]);
    await expect(test.services.meals.deleteMeal(crypto.randomUUID())).rejects.toMatchObject({
      name: 'EntityNotFoundError',
    });
    await expect(test.services.meals.restoreMeal(crypto.randomUUID())).rejects.toMatchObject({
      name: 'EntityNotFoundError',
    });
  });

  it('uses a single timestamp even when the clock moves during the transaction', async () => {
    const { meal, alerts } = await mealWithAlerts();
    const original = test.clock.now.bind(test.clock);
    let calls = 0;
    // Each now() call is 1 ms later, like a real clock inside a transaction.
    test.clock.now = () => new Date(original().getTime() + calls++);
    try {
      await test.services.meals.deleteMeal(meal.id);
    } finally {
      test.clock.now = original;
    }
    const mealDeletedAt = (await test.db.meals.get(meal.id))?.deletedAt;
    for (const a of alerts) expect((await test.db.alerts.get(a.id))?.deletedAt).toBe(mealDeletedAt);
  });
});

describe('usage counters on delete / restore (T26, AC31)', () => {
  it('delete −1 and restore +1 once per distinct food', async () => {
    const { meal } = await mealWithAlerts();
    expect((await test.repos.foods.get(seed('milk').id))?.useCount).toBe(1);
    await test.services.meals.deleteMeal(meal.id);
    expect((await test.repos.foods.get(seed('milk').id))?.useCount).toBe(0);
    expect((await test.repos.foods.get(seed('apple_raw').id))?.useCount).toBe(0);
    await test.services.meals.restoreMeal(meal.id);
    expect((await test.repos.foods.get(seed('milk').id))?.useCount).toBe(1);
    expect((await test.repos.foods.get(seed('apple_raw').id))?.useCount).toBe(1);
  });
});

describe('stage changes never touch existing alerts (T24, AC27)', () => {
  it('dietStage.changed (advance, regress, delete) creates, removes and rewrites no alert', async () => {
    const { meal } = await mealWithAlerts();
    const before = await test.db.alerts.toArray();
    test.clock.advance(60_000);
    const { entry } = await test.services.dietStages.changeStage('regular', '2026-10-24');
    test.clock.advance(60_000);
    await test.services.dietStages.changeStage('clear_liquid', '2026-10-24');
    test.clock.advance(60_000);
    await test.services.dietStages.deleteEntry(entry.id);
    expect(await test.db.alerts.toArray()).toEqual(before);
    expect((await test.repos.meals.get(meal.id))?.updatedAt).toBe(NOW);
  });
});
