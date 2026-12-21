// Spec 004 T9 (repository part, AC8): derived `foodIds` and `localDate`, queries, tombstones excluded.
import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HealthDb } from '../../db/database';
import type { Meal } from '../../domain/schemas/meal';
import { buildMeal, buildMealItem } from '../../test/factories/meal';
import { FixedClock } from '../../test/utils/FixedClock';
import type { MealWriteInput } from '../types';
import { DexieMealsRepository } from './meals-repository';

const DEVICE_ID = '11111111-1111-4111-8111-111111111111';
const T0 = '2026-10-24T13:05:00.000Z';
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const FOOD_A = id(901);
const FOOD_B = id(902);
let counter = 0;
let db: HealthDb;
let clock: FixedClock;
let repo: DexieMealsRepository;

beforeEach(async () => {
  db = new HealthDb(`test-meals-${counter++}`);
  await db.open();
  clock = new FixedClock(T0, 'America/Chicago');
  repo = new DexieMealsRepository({ db, clock, deviceId: DEVICE_ID });
});

afterEach(async () => {
  db.close();
  await Dexie.delete(db.name);
});

function input(
  n: number,
  eatenAt: string,
  foodIds: string[] = [FOOD_A],
  extra: Partial<MealWriteInput> = {},
): MealWriteInput {
  return {
    id: id(n),
    eatenAt,
    mealType: 'lunch',
    items: foodIds.map((foodId, i) => buildMealItem({ id: id(100 * n + i), foodId })),
    ...extra,
  };
}

describe('DexieMealsRepository write path (T9)', () => {
  it('derives foodIds as the distinct item food ids', async () => {
    const saved = await repo.put(input(1, T0, [FOOD_A, FOOD_B, FOOD_A]));
    expect(saved.items).toHaveLength(3);
    expect(saved.foodIds).toEqual([FOOD_A, FOOD_B]);
    expect(await db.meals.get(id(1))).toEqual(saved);
  });

  it('ignores caller-supplied foodIds and localDate', async () => {
    const saved = await repo.put(input(1, T0, [FOOD_A], { foodIds: [FOOD_B], localDate: '1999-01-01' }));
    expect(saved.foodIds).toEqual([FOOD_A]);
    expect(saved.localDate).toBe('2026-10-24');
  });

  it('derives localDate from eatenAt + tz: a 23:50 snack stays on its day', async () => {
    expect((await repo.put(input(1, '2026-10-25T04:50:00.000Z'))).localDate).toBe('2026-10-24');
    expect((await repo.put(input(2, '2026-10-25T04:50:00.000Z', [FOOD_A], { tz: 'Europe/Berlin' }))).localDate).toBe(
      '2026-10-25',
    );
  });

  it('DST fall-back night: 23:30 CST on Nov 1 stays on Nov 1', async () => {
    expect((await repo.put(input(1, '2026-11-02T05:30:00.000Z'))).localDate).toBe('2026-11-01');
    expect((await repo.put(input(2, '2026-11-01T06:30:00.000Z'))).localDate).toBe('2026-11-01');
  });

  it('recomputes localDate on edit with the stored tz', async () => {
    await repo.put(input(1, T0, [FOOD_A], { tz: 'Asia/Tokyo' }));
    clock.setTz('America/Chicago');
    const edited = await repo.put(input(1, '2026-10-24T16:00:00.000Z'));
    expect(edited.tz).toBe('Asia/Tokyo');
    expect(edited.localDate).toBe('2026-10-25');
  });

  it('bulkUpsert (import) recomputes derived fields', async () => {
    const imported = { ...buildMeal({ id: id(5) }), localDate: '2000-01-01', foodIds: [] } as Meal;
    await repo.bulkUpsert([imported], { preserveTimestamps: true });
    const row = await db.meals.get(id(5));
    expect(row?.localDate).toBe('2026-10-24');
    expect(row?.foodIds).toEqual([imported.items[0]?.foodId]);
  });
});

describe('DexieMealsRepository queries', () => {
  beforeEach(async () => {
    await repo.put(input(1, '2026-10-24T13:00:00.000Z', [FOOD_A]));
    await repo.put(input(2, '2026-10-24T18:00:00.000Z', [FOOD_B]));
    await repo.put(input(3, '2026-10-25T13:00:00.000Z', [FOOD_A, FOOD_B]));
    await repo.put(input(4, '2026-10-24T15:00:00.000Z', [FOOD_A]));
    await repo.softDelete(id(4));
  });

  it('listByLocalDate: live meals of the day by eatenAt; tombstones only when asked', async () => {
    expect((await repo.listByLocalDate('2026-10-24')).map((m) => m.id)).toEqual([id(1), id(2)]);
    expect((await repo.listByLocalDate('2026-10-24', { includeDeleted: true })).map((m) => m.id)).toEqual([
      id(1),
      id(4),
      id(2),
    ]);
  });

  it('listBetween: inclusive eatenAt range', async () => {
    expect((await repo.listBetween('2026-10-24T13:00:00.000Z', '2026-10-25T13:00:00.000Z')).map((m) => m.id)).toEqual([
      id(1),
      id(2),
      id(3),
    ]);
    expect((await repo.listBetween('2026-10-24T13:00:00.001Z', '2026-10-24T23:00:00.000Z')).map((m) => m.id)).toEqual([
      id(2),
    ]);
  });

  it('listByFood: via *foodIds, live by default', async () => {
    expect((await repo.listByFood(FOOD_A)).map((m) => m.id)).toEqual([id(1), id(3)]);
    expect((await repo.listByFood(FOOD_A, { includeDeleted: true })).map((m) => m.id)).toEqual([id(1), id(4), id(3)]);
    expect((await repo.listByFood(FOOD_B)).map((m) => m.id)).toEqual([id(2), id(3)]);
  });
});
