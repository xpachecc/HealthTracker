// Spec 005 T2 (AC2) and T4 repository part (AC4): reaction meal suggestions and the "Earlier meal…" day pages.
import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HealthDb } from '../../db/database';
import type { MealType } from '../../domain/schemas/meal';
import { buildMealItem } from '../../test/factories/meal';
import { FixedClock } from '../../test/utils/FixedClock';
import { DexieMealsRepository } from './meals-repository';

const DEVICE_ID = '11111111-1111-4111-8111-111111111111';
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
let counter = 0;
let db: HealthDb;
let repo: DexieMealsRepository;

beforeEach(async () => {
  db = new HealthDb(`test-meal-suggestions-${counter++}`);
  await db.open();
  repo = new DexieMealsRepository({
    db,
    clock: new FixedClock('2026-11-02T00:00:00.000Z', 'America/Chicago'),
    deviceId: DEVICE_ID,
  });
});

afterEach(async () => {
  db.close();
  await Dexie.delete(db.name);
});

const meal = (n: number, eatenAt: string, mealType: MealType = 'lunch') =>
  repo.put({ id: id(n), eatenAt, mealType, items: [buildMealItem({ id: id(100 + n) })] });

describe('listSuggestions (T2, AC2)', () => {
  const observedAt = '2026-10-24T19:00:00.000Z';

  it('window [observedAt − W, observedAt] inclusive, newest first, any meal type incl. drinks; deleted excluded', async () => {
    await meal(1, '2026-10-24T13:00:00.000Z'); // exactly W = 360 min before
    await meal(2, '2026-10-24T12:59:59.999Z'); // 1 ms outside
    await meal(3, '2026-10-24T16:15:00.000Z', 'drink');
    await meal(4, '2026-10-24T19:00:00.000Z', 'snack'); // = observedAt
    await meal(5, '2026-10-24T19:00:00.001Z'); // observedAt + 1 ms
    await meal(6, '2026-10-24T17:00:00.000Z');
    await repo.softDelete(id(6));
    expect((await repo.listSuggestions(observedAt, 360)).map((m) => m.id)).toEqual([id(4), id(3), id(1)]);
  });

  it('uses the given window size', async () => {
    await meal(1, '2026-10-24T13:00:00.000Z');
    await meal(2, '2026-10-24T15:30:00.000Z');
    expect((await repo.listSuggestions(observedAt, 240)).map((m) => m.id)).toEqual([id(2)]);
    expect((await repo.listSuggestions(observedAt, 720)).map((m) => m.id)).toEqual([id(2), id(1)]);
  });

  it('DST fall-back (America/Chicago 2026-11-01): the window is 360 instant minutes, not wall-clock hours', async () => {
    // observedAt 03:00 CST = 09:00Z. 360 min earlier = 03:00Z = 22:00 CDT on Oct 31 (wall clock shows 5 h earlier).
    await meal(1, '2026-11-01T03:00:00.000Z');
    await meal(2, '2026-11-01T02:59:59.999Z');
    expect((await repo.listSuggestions('2026-11-01T09:00:00.000Z', 360)).map((m) => m.id)).toEqual([id(1)]);
  });

  it('empty when no meals in the window', async () => {
    await meal(1, '2026-10-20T12:00:00.000Z');
    expect(await repo.listSuggestions(observedAt, 360)).toEqual([]);
  });
});

describe('listEarlierByDay (T4 repository part, AC4)', () => {
  beforeEach(async () => {
    // Chicago local days: Oct 24 (two meals), Oct 22, Oct 1, and a meal a year back. One deleted on Oct 22.
    await meal(1, '2026-10-24T13:00:00.000Z');
    await meal(2, '2026-10-24T17:00:00.000Z');
    await meal(3, '2026-10-22T17:00:00.000Z');
    await meal(4, '2026-10-22T18:00:00.000Z');
    await repo.softDelete(id(4));
    await meal(5, '2026-10-01T12:00:00.000Z');
    await meal(6, '2025-10-01T12:00:00.000Z');
  });

  it('strictly before `before`, grouped by local day, newest day and meal first, no age limit', async () => {
    const page = await repo.listEarlierByDay('2026-10-24T17:00:00.000Z', 10);
    expect(page.days.map((d) => [d.localDate, d.meals.map((m) => m.id)])).toEqual([
      ['2026-10-24', [id(1)]],
      ['2026-10-22', [id(3)]],
      ['2026-10-01', [id(5)]],
      ['2025-10-01', [id(6)]],
    ]);
    expect(page.nextBefore).toBeUndefined();
  });

  it('pages by local day; nextBefore continues with the next older day', async () => {
    const first = await repo.listEarlierByDay('2026-10-25T00:00:00.000Z', 2);
    expect(first.days.map((d) => [d.localDate, d.meals.map((m) => m.id)])).toEqual([
      ['2026-10-24', [id(2), id(1)]],
      ['2026-10-22', [id(3)]],
    ]);
    expect(first.nextBefore).toBe('2026-10-22T17:00:00.000Z');
    const second = await repo.listEarlierByDay(first.nextBefore ?? '', 2);
    expect(second.days.map((d) => d.localDate)).toEqual(['2026-10-01', '2025-10-01']);
    expect(second.nextBefore).toBeUndefined();
  });

  it('a date jump is a page starting before a chosen instant', async () => {
    const page = await repo.listEarlierByDay('2026-10-02T05:00:00.000Z', 1);
    expect(page.days.map((d) => d.localDate)).toEqual(['2026-10-01']);
    expect(page.nextBefore).toBe('2026-10-01T12:00:00.000Z');
  });
});
