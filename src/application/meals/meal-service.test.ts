// Spec 004 MealService.logMeal / previewNotes: T6 (AC5), T18 (AC17), T19 (AC18), NPO (AC19), constraints (AC22),
// T21 (AC24), T29 (AC34 meal part), T26 (AC31 create part), AC8, T36 (AC45 service part); events only after commit.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StageCode } from '../../domain/reference/diet-stages';
import { SEED_FOODS } from '../../domain/reference/seed-foods';
import type { DomainEvent } from '../events/domain-events';
import { StorageFullError } from '../../repositories/types';
import { buildDietStageEntry } from '../../test/factories/diet-stage-entry';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import type { MealDraft, MealDraftItem } from './meal-service';

// FixedClock default: 2026-10-24T13:05:00.000Z (08:05 Chicago).
const NOW = '2026-10-24T13:05:00.000Z';
let test: TestServices;
let events: DomainEvent[];

beforeEach(async () => {
  test = await createTestServices();
  await test.services.foodSeeds.ensureSeeds();
  events = [];
  for (const type of ['meal.saved', 'meal.deleted', 'meal.restored'] as const)
    test.events.on(type, (e) => void events.push(e));
});

afterEach(async () => {
  vi.restoreAllMocks();
  await test.dispose();
});

const seed = (key: string) => {
  const row = SEED_FOODS.find((r) => r.seedKey === key);
  if (row === undefined) throw new Error(key);
  return row;
};
const service = () => test.services.meals;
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
const draft = (items: MealDraftItem[], overrides: Partial<MealDraft> = {}): MealDraft => ({
  eatenAt: NOW,
  mealType: 'breakfast',
  items,
  ...overrides,
});

async function setStage(stageCode: StageCode, startedAt = '2026-10-01T05:00:00.000Z') {
  const entry = buildDietStageEntry({ id: crypto.randomUUID(), stageCode, startedAt, direction: 'start' });
  await test.repos.dietStages.bulkUpsert([entry], { preserveTimestamps: true });
}

async function setConstraints(p: { allergies?: string[]; intolerances?: string[]; preferences?: string[] }) {
  await test.services.profile.update({ allergies: [], intolerances: [], preferences: [], ...p });
}

describe('logMeal — meal, foods and usage (AC5, AC8, AC31)', () => {
  it('AC8: 3 items → one meal with distinct foodIds, derived localDate, meal.saved after commit', async () => {
    const { meal, alerts } = await service().logMeal(
      draft([fromSeed('water'), fromSeed('rice_white'), fromSeed('water', { quantity: 4 })]),
    );
    expect(meal.items).toHaveLength(3);
    expect(meal.foodIds).toEqual([seed('water').id, seed('rice_white').id]);
    expect(meal).toMatchObject({ eatenAt: NOW, localDate: '2026-10-24', tz: 'America/Chicago', mealType: 'breakfast' });
    expect(meal.items[0]).toMatchObject({
      foodName: 'Water',
      preparation: 'as_is',
      quantity: 8,
      unit: 'fl_oz',
      isFluid: true,
    });
    expect(alerts).toEqual([]);
    expect(await test.db.meals.get(meal.id)).toEqual(meal);
    expect(events).toEqual([{ type: 'meal.saved', id: meal.id, localDate: '2026-10-24' }]);
  });

  it('T6 / AC5: a typed new food and the meal are created together; tolerance not_tried, no earliestStage/seedKey', async () => {
    const { meal } = await service().logMeal(
      draft([{ foodName: 'custard', preparation: 'baked', quantity: 0.5, unit: 'cup', isFluid: false }]),
    );
    const created = await test.repos.foods.findLiveByKey('custard', '');
    expect(created).toMatchObject({
      name: 'custard',
      tolerance: 'not_tried',
      useCount: 1,
      lastUsedAt: NOW,
      defaultUnit: 'cup',
    });
    expect(created).not.toHaveProperty('earliestStage');
    expect(created).not.toHaveProperty('seedKey');
    expect(meal.items[0]?.foodId).toBe(created?.id);
  });

  it('T6: an abort mid-transaction leaves neither the new food nor the meal, and emits nothing', async () => {
    const alertsTable = Object.getPrototypeOf(test.db.foods) as { put: (...args: unknown[]) => Promise<unknown> };
    const original = alertsTable.put;
    let calls = 0;
    vi.spyOn(alertsTable, 'put').mockImplementation(function (this: unknown, ...args: unknown[]) {
      calls += 1;
      // 1st put = new food, 2nd = meal; fail on the 3rd (usage update).
      if (calls === 3) return Promise.reject(new Error('injected'));
      return original.apply(this, args);
    });
    await expect(
      service().logMeal(
        draft([{ foodName: 'custard', preparation: 'baked', quantity: 1, unit: 'cup', isFluid: false }]),
      ),
    ).rejects.toThrow('injected');
    vi.restoreAllMocks();
    expect(await test.repos.foods.findLiveByKey('custard', '')).toBeUndefined();
    expect(await test.db.meals.count()).toBe(0);
    expect(events).toEqual([]);
  });

  it('AC31: lastUsedAt = save time and useCount + 1 once per distinct food', async () => {
    await service().logMeal(draft([fromSeed('water'), fromSeed('water'), fromSeed('banana')]));
    test.clock.advance(60_000);
    await service().logMeal(draft([fromSeed('water')], { eatenAt: test.clock.now().toISOString() }));
    expect(await test.repos.foods.get(seed('water').id)).toMatchObject({
      useCount: 2,
      lastUsedAt: '2026-10-24T13:06:00.000Z',
    });
    expect(await test.repos.foods.get(seed('banana').id)).toMatchObject({ useCount: 1, lastUsedAt: NOW });
  });

  it('AC15: a brand on a catalog item links a branded food (snapshots name and brand)', async () => {
    const { meal } = await service().logMeal(draft([fromSeed('broth_chicken', { brand: 'Swanson' })]));
    const branded = await test.repos.foods.findLiveByKey('chicken broth clear', 'swanson');
    expect(branded).toMatchObject({ brand: 'Swanson', earliestStage: 'clear_liquid', tags: ['poultry'] });
    expect(meal.items[0]).toMatchObject({ foodId: branded?.id, foodName: 'Chicken broth, clear', brand: 'Swanson' });
  });

  it('snapshots mlPerUnit only when the count unit equals the food default unit', async () => {
    const icePop = await test.repos.foods.get(seed('ice_pop').id);
    if (!icePop) throw new Error('missing');
    await test.repos.foods.put({ ...icePop, mlPerUnit: 60 });
    const { meal } = await service().logMeal(draft([fromSeed('ice_pop'), fromSeed('ice_pop', { unit: 'serving' })]));
    expect(meal.items[0]?.mlPerUnit).toBe(60);
    expect(meal.items[1]).not.toHaveProperty('mlPerUnit');
  });

  it('T29 (meal part): logMeal never changes tolerance', async () => {
    const water = await test.repos.foods.get(seed('water').id);
    if (!water) throw new Error('missing');
    await test.repos.foods.put({ ...water, tolerance: 'avoid', toleranceUpdatedAt: '2026-10-20T00:00:00.000Z' });
    await service().logMeal(
      draft([fromSeed('water'), { foodName: 'Jelly', preparation: 'as_is', quantity: 1, unit: 'cup', isFluid: false }]),
    );
    expect(await test.repos.foods.get(seed('water').id)).toMatchObject({
      tolerance: 'avoid',
      toleranceUpdatedAt: '2026-10-20T00:00:00.000Z',
    });
  });

  it('validation: eatenAt > now + 5 min and an invalid item reject with nothing written', async () => {
    await expect(
      service().logMeal(draft([fromSeed('water')], { eatenAt: '2026-10-24T13:10:00.001Z' })),
    ).rejects.toThrow();
    await expect(service().logMeal(draft([fromSeed('water', { quantity: 0 })]))).rejects.toThrow();
    await expect(service().logMeal(draft([fromSeed('water', { preparation: 'other' })]))).rejects.toThrow();
    await expect(service().logMeal(draft([]))).rejects.toThrow();
    await expect(
      service().logMeal(draft([{ foodName: 'Pie', preparation: 'baked', quantity: -1, unit: 'cup', isFluid: false }])),
    ).rejects.toThrow();
    expect(await test.db.meals.count()).toBe(0);
    expect(await test.repos.foods.findLiveByKey('pie', '')).toBeUndefined();
    expect(events).toEqual([]);
  });

  it('T36: a quota failure rejects with StorageFullError, writes nothing and logs nothing', async () => {
    const consoleSpies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => undefined),
    );
    const proto = Object.getPrototypeOf(test.db.meals) as { put: (...args: unknown[]) => Promise<unknown> };
    const original = proto.put;
    vi.spyOn(proto, 'put').mockImplementation(function (this: { name?: string }, ...args: unknown[]) {
      if (this.name === 'meals')
        return Promise.reject(Object.assign(new Error('quota'), { name: 'QuotaExceededError' }));
      return original.apply(this, args);
    });
    await expect(
      service().logMeal(
        draft([
          fromSeed('banana'),
          { foodName: 'Secret soup', preparation: 'boiled', quantity: 1, unit: 'cup', isFluid: true },
        ]),
      ),
    ).rejects.toBeInstanceOf(StorageFullError);
    vi.mocked(proto.put).mockRestore();
    expect(await test.db.meals.count()).toBe(0);
    expect(await test.repos.foods.findLiveByKey('secret soup', '')).toBeUndefined();
    expect((await test.repos.foods.get(seed('banana').id))?.useCount).toBe(0);
    for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled();
    expect(events).toEqual([]);
  });
});

describe('logMeal — stage notes (AC16–AC21, AC24)', () => {
  it('T18 / AC17: exactly one stage Alert with the AC17 fields', async () => {
    await setStage('full_liquid');
    const { meal, alerts } = await service().logMeal(draft([fromSeed('apple_raw')]));
    const item = meal.items[0];
    if (!item) throw new Error('no item');
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      kind: 'stage_note',
      source: 'rules',
      status: 'unread',
      ruleId: 'stage.earliest_after_current',
      relatedType: 'meal_item',
      relatedId: item.id,
      relatedParentId: meal.id,
      stageCode: 'full_liquid',
      messageKey: 'stage.not_typical',
      messageParams: { stageName: 'Full liquid', foodName: 'Apple, raw with skin', earliestStageName: 'Regular' },
      message: 'Not typical for the Full liquid stage. Apple, raw with skin is usually introduced at Regular.',
      dedupKey: `stage:${item.id}:stage.earliest_after_current`,
      refinementStatus: 'not_applicable',
    });
    expect(await test.db.alerts.toArray()).toEqual(alerts);
  });

  it('T19 / AC18: an item removed before saving gets no alert (only saved items are checked)', async () => {
    await setStage('full_liquid');
    const { alerts } = await service().logMeal(draft([fromSeed('milk')]));
    expect(alerts).toEqual([]);
  });

  it('AC19: NPO → one stage.npo_any_intake alert per item, also for water', async () => {
    await setStage('npo');
    const { alerts } = await service().logMeal(
      draft([
        fromSeed('water'),
        { foodName: 'Custard', preparation: 'baked', quantity: 1, unit: 'cup', isFluid: false },
      ]),
    );
    expect(alerts.map((a) => [a.ruleId, a.messageKey, a.message, a.stageCode])).toEqual([
      ['stage.npo_any_intake', 'stage.npo', 'Not typical for the NPO (nothing by mouth) stage.', 'npo'],
      ['stage.npo_any_intake', 'stage.npo', 'Not typical for the NPO (nothing by mouth) stage.', 'npo'],
    ]);
  });

  it('AC20 / AC21: unknown earliestStage or no stage → no stage alert', async () => {
    expect((await service().logMeal(draft([fromSeed('apple_raw')]))).alerts).toEqual([]);
    await setStage('clear_liquid');
    expect(
      (
        await service().logMeal(
          draft([{ foodName: 'Custard', preparation: 'baked', quantity: 1, unit: 'cup', isFluid: false }]),
        )
      ).alerts,
    ).toEqual([]);
  });

  it('T21 / AC24: a backdated meal uses the stage open at eatenAt across a boundary on the DST night', async () => {
    // Pureed until Nov 1 00:00 CDT (05:00Z), Soft from then; the clock is on Nov 2.
    await test.repos.dietStages.bulkUpsert(
      [
        buildDietStageEntry({
          id: crypto.randomUUID(),
          stageCode: 'pureed',
          startedAt: '2026-10-20T05:00:00.000Z',
          endedAt: '2026-11-01T05:00:00.000Z',
          direction: 'start',
        }),
        buildDietStageEntry({
          id: crypto.randomUUID(),
          stageCode: 'soft',
          startedAt: '2026-11-01T05:00:00.000Z',
          direction: 'advance',
        }),
      ],
      { preserveTimestamps: true },
    );
    test.clock.set('2026-11-02T15:00:00.000Z');
    const before = await service().logMeal(
      draft([fromSeed('eggs_scrambled', { preparation: 'other', preparationOther: 'Scrambled' })], {
        eatenAt: '2026-11-01T04:30:00.000Z',
      }),
    );
    expect(before.meal.localDate).toBe('2026-10-31');
    expect(before.alerts).toHaveLength(1);
    expect(before.alerts[0]).toMatchObject({
      stageCode: 'pureed',
      messageParams: { stageName: 'Pureed', earliestStageName: 'Soft foods' },
    });
    const after = await service().logMeal(
      draft([fromSeed('eggs_scrambled', { preparation: 'other', preparationOther: 'Scrambled' })], {
        eatenAt: '2026-11-01T06:30:00.000Z',
      }),
    );
    expect(after.meal.localDate).toBe('2026-11-01');
    expect(after.alerts).toEqual([]);
  });
});

describe('logMeal — constraint notes (AC22, AC23)', () => {
  it('AC22: intolerance lactose + Milk → separate constraint.match alert, independent of stage', async () => {
    await setConstraints({ intolerances: ['lactose'] });
    const { meal, alerts } = await service().logMeal(draft([fromSeed('milk')]));
    const itemId = meal.items[0]?.id;
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      kind: 'stage_note',
      source: 'rules',
      ruleId: 'constraint.match',
      messageKey: 'constraint.match',
      message: 'You listed lactose as an intolerance.',
      dedupKey: `constraint:${itemId}`,
      relatedId: itemId,
      refinementStatus: 'not_applicable',
    });
    expect(alerts[0]?.messageParams?.constraints).toBe('lactose');
    expect(alerts[0]).not.toHaveProperty('stageCode');
  });

  it('stage and constraint notes on one item → two alerts (stage first)', async () => {
    await setStage('clear_liquid');
    await setConstraints({ intolerances: ['lactose'], preferences: ['vegan'] });
    const { alerts } = await service().logMeal(draft([fromSeed('milk')]));
    expect(alerts.map((a) => [a.ruleId, a.message])).toEqual([
      [
        'stage.earliest_after_current',
        'Not typical for the Clear liquid stage. Milk is usually introduced at Full liquid.',
      ],
      ['constraint.match', 'You listed lactose as an intolerance. You listed vegan as a preference.'],
    ]);
  });

  it('AC23: a user food "Peanut butter toast" matches allergy peanuts by name', async () => {
    await setConstraints({ allergies: ['peanuts'] });
    const { alerts } = await service().logMeal(
      draft([{ foodName: 'Peanut butter toast', preparation: 'baked', quantity: 1, unit: 'piece', isFluid: false }]),
    );
    expect(alerts.map((a) => a.message)).toEqual(['You listed peanuts as an allergy.']);
  });

  it('Q-004-9 (user decision 2026-10-25): an over-long constraint note is stored trimmed to 600 chars', async () => {
    const long = (n: number) => `${'z'.repeat(55)} dairy ${n}`.slice(0, 60);
    const names = [1, 2, 3, 4].map(long);
    await setConstraints({ allergies: names, intolerances: names.map((n) => `${n}i`.slice(-60)), preferences: [] });
    const food = {
      foodName: `Toast ${'z'.repeat(55)} dairy 1`,
      preparation: 'baked' as const,
      quantity: 1,
      unit: 'piece' as const,
      isFluid: false,
    };
    const { alerts } = await service().logMeal(draft([food]));
    for (const alert of alerts) expect(alert.message.length).toBeLessThanOrEqual(600);
  });
});

describe('previewNotes equals the stored alerts', () => {
  it('same messages, keys and params as logMeal for the same draft', async () => {
    await setStage('full_liquid');
    await setConstraints({ intolerances: ['lactose'] });
    const items = [fromSeed('apple_raw', { id: crypto.randomUUID() }), fromSeed('milk', { id: crypto.randomUUID() })];
    const d = draft(items);
    const foods = await Promise.all(items.map((i) => test.repos.foods.get(i.foodId ?? '')));
    const preview = service().previewNotes(d, {
      foods,
      stageEntries: await test.repos.dietStages.listLive(),
      profile: await test.repos.profile.get(),
    });
    const { alerts } = await service().logMeal(d);
    const previewed = preview
      .flatMap((n) => n.notes)
      .map((n) => [n.itemId, n.ruleId, n.messageKey, n.messageParams, n.message, n.dedupKey]);
    const stored = alerts.map((a) => [a.relatedId, a.ruleId, a.messageKey, a.messageParams, a.message, a.dedupKey]);
    expect(previewed).toEqual(stored);
    expect(preview.map((n) => n.stageOutcome)).toEqual(['not_typical', 'typical']);
  });

  it('a new typed food without catalog data → unknown stage outcome, name-based constraint match', async () => {
    await setStage('soft');
    const preview = service().previewNotes(
      draft([{ foodName: 'Peanut butter toast', preparation: 'baked', quantity: 1, unit: 'piece', isFluid: false }]),
      {
        foods: [undefined],
        stageEntries: await test.repos.dietStages.listLive(),
        profile: { allergies: ['peanuts'], intolerances: [], preferences: [] },
      },
    );
    expect(preview).toEqual([
      expect.objectContaining({
        itemId: '0',
        stageOutcome: 'unknown',
        notes: [expect.objectContaining({ message: 'You listed peanuts as an allergy.' })],
      }),
    ]);
  });

  it('no stage at eatenAt → none', () => {
    const preview = service().previewNotes(draft([fromSeed('apple_raw')]), { foods: [undefined], stageEntries: [] });
    expect(preview[0]?.stageOutcome).toBe('none');
  });
});
