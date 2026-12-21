// Spec 007 AC26 (C4): after an import, food `useCount` / `lastUsedAt` are recomputed from the live meals; nothing
// else (tolerance included) changes, and foods already right are not rewritten.
import { afterEach, describe, expect, it } from 'vitest';
import { buildFood, buildMeal, buildMealItem } from '../../test/factories';
import { FixedClock } from '../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import { foodUsage, recomputeFoodUsage } from './food-usage-reconcile';

let test: TestServices | undefined;
afterEach(async () => {
  await test?.dispose();
  test = undefined;
});

const A = '7a000000-0000-4000-8000-000000000001';
const B = '7a000000-0000-4000-8000-000000000002';
const C = '7a000000-0000-4000-8000-000000000003';
const meal = (id: string, createdAt: string, foodIds: string[], deletedAt?: string) =>
  buildMeal({
    id,
    createdAt,
    updatedAt: createdAt,
    ...(deletedAt === undefined ? {} : { deletedAt }),
    items: foodIds.map((foodId, i) => buildMealItem({ id: `${id.slice(0, -2)}${String(i).padStart(2, '0')}`, foodId })),
  });

describe('foodUsage', () => {
  it('counts live meals per food once and keeps the newest save time', () => {
    const usage = foodUsage([
      meal('7b000000-0000-4000-8000-000000000001', '2026-10-20T12:00:00.000Z', [A, A, B]),
      meal('7b000000-0000-4000-8000-000000000002', '2026-10-22T12:00:00.000Z', [A]),
      meal('7b000000-0000-4000-8000-000000000003', '2026-10-23T12:00:00.000Z', [B], '2026-10-23T13:00:00.000Z'),
    ]);
    expect(usage.get(A)).toEqual({ useCount: 2, lastUsedAt: '2026-10-22T12:00:00.000Z' });
    expect(usage.get(B)).toEqual({ useCount: 1, lastUsedAt: '2026-10-20T12:00:00.000Z' });
    expect(usage.has(C)).toBe(false);
  });
});

describe('recomputeFoodUsage (AC26)', () => {
  it('rewrites only foods whose usage differs; tolerance and the rest unchanged', async () => {
    const t = await createTestServices({ clock: new FixedClock('2026-10-26T12:00:00.000Z') });
    test = t;
    const stale = buildFood({ id: A, useCount: 9, tolerance: 'avoid', toleranceUpdatedAt: '2026-10-01T00:00:00.000Z' });
    const right = buildFood({
      id: B,
      name: 'Rice',
      nameKey: 'rice',
      useCount: 1,
      lastUsedAt: '2026-10-20T12:00:00.000Z',
    });
    const unused = buildFood({
      id: C,
      name: 'Tea',
      nameKey: 'tea',
      useCount: 3,
      lastUsedAt: '2026-10-01T00:00:00.000Z',
      deletedAt: '2026-10-02T00:00:00.000Z',
    });
    await t.db.foods.bulkPut([stale, right, unused]);
    await t.db.meals.bulkPut([
      meal('7b000000-0000-4000-8000-000000000001', '2026-10-20T12:00:00.000Z', [A, B]),
      meal('7b000000-0000-4000-8000-000000000002', '2026-10-22T12:00:00.000Z', [A]),
    ]);

    expect(await recomputeFoodUsage({ foods: t.repos.foods, meals: t.repos.meals, uow: t.uow })).toBe(2);
    expect(await t.db.foods.get(A)).toEqual({
      ...stale,
      useCount: 2,
      lastUsedAt: '2026-10-22T12:00:00.000Z',
      updatedAt: '2026-10-26T12:00:00.000Z',
    });
    expect(await t.db.foods.get(B)).toEqual(right);
    const { lastUsedAt: _gone, ...unusedRest } = unused;
    void _gone;
    expect(await t.db.foods.get(C)).toEqual({ ...unusedRest, useCount: 0, updatedAt: '2026-10-26T12:00:00.000Z' });
    expect(await recomputeFoodUsage({ foods: t.repos.foods, meals: t.repos.meals, uow: t.uow })).toBe(0);
  });
});
