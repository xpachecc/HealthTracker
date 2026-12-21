// Spec 007 T29 (AC30): food natural-key match — no insert, item and goal `foodId`s rewritten (with `foodIds`
// recomputed), tolerance taken only when the incoming `toleranceUpdatedAt` is later, favorite = local OR incoming.
import { describe, expect, it } from 'vitest';
import minimal from '../../test/fixtures/export/v1-minimal.json';
import { buildFood, buildMeal, buildMealItem } from '../../test/factories';
import { ExportEnvelopeV1Schema, type ExportEnvelopeV1 } from '../schemas/export-envelope';
import type { Goal } from '../schemas/goal';
import { applyPlan, planMerge } from './plan';
import { foodKey, matchFoods, mergeMatchedFood, remapGoalFood, remapMealFoods } from './remap-foods';
import type { LocalTables } from './validate';

const NOW = '2026-11-03T12:00:00.000Z';
const LOCAL_ID = '1a000000-0000-4000-8000-000000000001';
const INCOMING_ID = '1a000000-0000-4000-8000-000000000002';
const OTHER_ID = '1a000000-0000-4000-8000-000000000003';

const localFood = buildFood({ id: LOCAL_ID, name: 'Applesauce', nameKey: 'applesauce', brand: 'Mott’s' });
const incomingFood = buildFood({ id: INCOMING_ID, name: 'applesauce', nameKey: 'applesauce', brand: 'motts' });

function envelope(): ExportEnvelopeV1 {
  const env = ExportEnvelopeV1Schema.parse(structuredClone(minimal));
  env.tables.settings = [];
  return env;
}
function locals(): LocalTables {
  return { ...envelope().tables };
}

describe('matchFoods', () => {
  it('matches a live local food by (nameKey, brandKey) when the id is new', () => {
    expect(foodKey(localFood)).toBe(foodKey(incomingFood));
    const { idMap, byLocalId } = matchFoods([incomingFood], [localFood]);
    expect([...idMap]).toEqual([[INCOMING_ID, LOCAL_ID]]);
    expect(byLocalId.get(LOCAL_ID)).toEqual([incomingFood]);
  });

  it('does not match on id collisions, other brands, or local tombstones', () => {
    expect(matchFoods([{ ...incomingFood, id: LOCAL_ID }], [localFood]).idMap.size).toBe(0);
    expect(matchFoods([{ ...incomingFood, brand: 'Other' }], [localFood]).idMap.size).toBe(0);
    expect(matchFoods([{ ...incomingFood, brand: undefined }], [localFood]).idMap.size).toBe(0);
    expect(matchFoods([incomingFood], [{ ...localFood, deletedAt: NOW }]).idMap.size).toBe(0);
  });

  it('a tombstoned id elsewhere in local data counts as an id match', () => {
    const tomb = { ...incomingFood, deletedAt: NOW, nameKey: 'something else' };
    expect(matchFoods([incomingFood], [localFood, tomb]).idMap.size).toBe(0);
  });
});

describe('mergeMatchedFood', () => {
  it('takes tolerance only from a later toleranceUpdatedAt', () => {
    const base = { ...localFood, tolerance: 'caution' as const, toleranceUpdatedAt: '2026-10-10T00:00:00.000Z' };
    const newer = { ...incomingFood, tolerance: 'tolerated' as const, toleranceUpdatedAt: '2026-10-20T00:00:00.000Z' };
    const older = { ...incomingFood, tolerance: 'avoid' as const, toleranceUpdatedAt: '2026-10-01T00:00:00.000Z' };
    expect(mergeMatchedFood(base, [newer], NOW)).toMatchObject({
      tolerance: 'tolerated',
      toleranceUpdatedAt: newer.toleranceUpdatedAt,
      updatedAt: NOW,
    });
    expect(mergeMatchedFood(base, [older], NOW)).toBeUndefined();
    expect(mergeMatchedFood(base, [{ ...incomingFood, tolerance: 'avoid' }], NOW)).toBeUndefined();
  });

  it('a local food never set takes a set incoming tolerance', () => {
    const set = { ...incomingFood, tolerance: 'avoid' as const, toleranceUpdatedAt: '2026-10-20T00:00:00.000Z' };
    expect(mergeMatchedFood(localFood, [set], NOW)).toMatchObject({ tolerance: 'avoid' });
  });

  it('isFavorite = local OR incoming', () => {
    expect(mergeMatchedFood(localFood, [{ ...incomingFood, isFavorite: true }], NOW)?.isFavorite).toBe(true);
    expect(mergeMatchedFood({ ...localFood, isFavorite: true }, [incomingFood], NOW)).toBeUndefined();
  });
});

describe('remapMealFoods / remapGoalFood', () => {
  const idMap = new Map([[INCOMING_ID, LOCAL_ID]]);

  it('rewrites item foodIds and recomputes foodIds; untouched meals are returned as is', () => {
    const meal = buildMeal({
      items: [
        buildMealItem({ id: '2a000000-0000-4000-8000-000000000001', foodId: INCOMING_ID }),
        buildMealItem({ id: '2a000000-0000-4000-8000-000000000002', foodId: LOCAL_ID }),
        buildMealItem({ id: '2a000000-0000-4000-8000-000000000003', foodId: OTHER_ID }),
      ],
    });
    const out = remapMealFoods(meal, idMap, NOW);
    expect(out.items.map((item) => item.foodId)).toEqual([LOCAL_ID, LOCAL_ID, OTHER_ID]);
    expect(out.foodIds).toEqual([LOCAL_ID, OTHER_ID]);
    expect(out.updatedAt).toBe(NOW);
    const plain = buildMeal({ items: [buildMealItem({ foodId: OTHER_ID })] });
    expect(remapMealFoods(plain, idMap, NOW)).toBe(plain);
  });

  it('rewrites a goal rule.params.foodId (synthetic v2 goal row)', () => {
    const goal = {
      id: '3a000000-0000-4000-8000-000000000001',
      createdAt: NOW,
      updatedAt: '2026-10-01T00:00:00.000Z',
      tz: 'America/Chicago',
      schemaVersion: 1,
      rule: { kind: 'count', metricId: 'food.cleanExposures', params: { foodId: INCOMING_ID }, target: 3 },
    } as Goal;
    expect(remapGoalFood(goal, idMap, NOW)).toMatchObject({
      rule: { kind: 'count', params: { foodId: LOCAL_ID }, target: 3 },
      updatedAt: NOW,
    });
    const stub: Goal = { ...goal };
    delete (stub as Record<string, unknown>).rule;
    expect(remapGoalFood(stub, idMap, NOW)).toBe(stub);
  });
});

describe('planMerge with a natural-key food match (T29)', () => {
  function scenario() {
    const local = locals();
    local.foods = [{ ...localFood, tolerance: 'caution', toleranceUpdatedAt: '2026-10-10T00:00:00.000Z' }];
    const env = envelope();
    env.tables.foods = [
      { ...incomingFood, tolerance: 'tolerated', toleranceUpdatedAt: '2026-10-20T00:00:00.000Z', isFavorite: true },
    ];
    env.tables.meals = [buildMeal({ items: [buildMealItem({ foodId: INCOMING_ID })] })];
    env.tables.goals = [
      {
        id: '3a000000-0000-4000-8000-000000000002',
        createdAt: NOW,
        updatedAt: '2026-10-01T00:00:00.000Z',
        tz: 'America/Chicago',
        schemaVersion: 1,
        rule: { kind: 'count', params: { foodId: INCOMING_ID } },
      } as Goal,
    ];
    return { env, local };
  }

  it('does not insert the incoming food; rewrites references; merges tolerance and favorite', () => {
    const { env, local } = scenario();
    const plan = planMerge(env, local, NOW);
    expect(plan.writes.foods.map((food) => food.id)).toEqual([LOCAL_ID]);
    expect(plan.counts.foods).toEqual({ inserted: 0, updated: 1 });
    expect(plan.writes.foods[0]).toMatchObject({ tolerance: 'tolerated', isFavorite: true, updatedAt: NOW });
    expect(plan.writes.meals[0]).toMatchObject({ foodIds: [LOCAL_ID], updatedAt: NOW });
    expect(plan.writes.meals[0]?.items[0]?.foodId).toBe(LOCAL_ID);
    expect((plan.writes.goals[0] as Record<string, unknown>).rule).toEqual({
      kind: 'count',
      params: { foodId: LOCAL_ID },
    });
  });

  it('is idempotent: the same file combined again adds nothing', () => {
    const { env, local } = scenario();
    const merged = applyPlan(local, planMerge(env, local, NOW));
    const again = planMerge(env, merged, '2026-11-04T12:00:00.000Z');
    expect(again.isNoop).toBe(true);
  });
});
