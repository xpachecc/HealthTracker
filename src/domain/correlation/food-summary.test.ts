// Spec 012 A1 (AC1, AC2, AC5, AC7): per-food exposures N and "symptoms after" M in one pass, same rules as foodEvidence.
import { describe, expect, it } from 'vitest';
import { buildMeal, buildMealItem } from '../../test/factories/meal';
import { buildNotFoodRelatedReaction, buildReaction } from '../../test/factories/reaction';
import { foodEvidence, type EvidenceReaction } from './exposures';
import { summarizeFoods } from './food-summary';

const FOOD = '9a3e5c1d-2b4f-4c6a-8e7d-0f1a2b3c4d5e';
const OTHER = '7b7b7b7b-7b7b-47b7-87b7-7b7b7b7b7b7b';
const NEVER = '6c6c6c6c-6c6c-46c6-86c6-6c6c6c6c6c6c';
const mealId = (i: number) => `10000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
const reactionId = (i: number) => `20000000-0000-4000-8000-${String(i).padStart(12, '0')}`;

function meal(i: number, items = [buildMealItem({ id: mealId(100 + i), foodId: FOOD })], deletedAt?: string) {
  const day = String(i + 1).padStart(2, '0');
  return buildMeal({
    id: mealId(i),
    eatenAt: `2026-10-${day}T17:00:00.000Z`,
    localDate: `2026-10-${day}`,
    items,
    ...(deletedAt === undefined ? {} : { deletedAt }),
  });
}
const linked = (i: number, mealIds: string[], extra: Partial<EvidenceReaction> = {}): EvidenceReaction => ({
  id: reactionId(i),
  mealIds,
  notFoodRelated: false,
  ...extra,
});

describe('summarizeFoods', () => {
  it('AC7 (closes 004 AC35): 10 meals, one at 0 %, 2 reactions on one meal, a not-food-related one → N 9, M 1', () => {
    const meals = [
      ...Array.from({ length: 9 }, (_, i) => meal(i)),
      meal(9, [buildMealItem({ id: mealId(109), foodId: FOOD, percentEaten: 0 })]),
    ];
    const reactions = [
      buildReaction({ id: reactionId(1), mealIds: [mealId(4)] }),
      buildReaction({ id: reactionId(2), mealIds: [mealId(4)] }),
      buildNotFoodRelatedReaction({
        id: reactionId(3),
        observedAt: '2026-10-07T19:00:00.000Z',
        localDate: '2026-10-07',
      }),
    ];
    expect(summarizeFoods(meals, reactions).get(FOOD)).toEqual({ n: 9, m: 1 });
  });

  it('AC2: a food never eaten (or only at 0 %) is absent', () => {
    const summary = summarizeFoods([meal(0, [buildMealItem({ id: mealId(100), foodId: OTHER, percentEaten: 0 })])], []);
    expect(summary.has(OTHER)).toBe(false);
    expect(summary.has(NEVER)).toBe(false);
    expect(summarizeFoods([], []).size).toBe(0);
  });

  it('AC5 scenario: small samples are counted as-is (the "too few" label is UI)', () => {
    const summary = summarizeFoods([meal(0), meal(1)], [linked(1, [mealId(1)])]);
    expect(summary.get(FOOD)).toEqual({ n: 2, m: 1 });
  });

  it('one meal with two foods counts once for each; several items of one food count once', () => {
    const items = [
      buildMealItem({ id: mealId(200), foodId: FOOD }),
      buildMealItem({ id: mealId(201), foodId: FOOD, percentEaten: 50 }),
      buildMealItem({ id: mealId(202), foodId: OTHER }),
    ];
    const summary = summarizeFoods([meal(0, items)], [linked(1, [mealId(0)])]);
    expect(summary.get(FOOD)).toEqual({ n: 1, m: 1 });
    expect(summary.get(OTHER)).toEqual({ n: 1, m: 1 });
  });

  it('ignores deleted meals, deleted reactions, and malformed not-food-related links', () => {
    const meals = [meal(0), meal(1), meal(2, undefined, '2026-10-20T00:00:00.000Z')];
    const reactions = [
      linked(1, [mealId(0)], { deletedAt: '2026-10-20T00:00:00.000Z' }),
      linked(2, [mealId(1)], { notFoodRelated: true }),
      linked(3, [mealId(2)]),
    ];
    expect(summarizeFoods(meals, reactions).get(FOOD)).toEqual({ n: 2, m: 0 });
  });

  it('matches foodEvidence n / linked.length for every food', () => {
    const meals = Array.from({ length: 12 }, (_, i) =>
      meal(i, [
        buildMealItem({
          id: mealId(300 + i),
          foodId: i % 2 === 0 ? FOOD : OTHER,
          ...(i % 5 === 0 ? { percentEaten: 0 } : {}),
        }),
        ...(i % 3 === 0 ? [buildMealItem({ id: mealId(400 + i), foodId: OTHER })] : []),
      ]),
    );
    const reactions = [
      linked(1, [mealId(2), mealId(3)]),
      linked(2, [mealId(6)]),
      linked(3, [mealId(9)], { notFoodRelated: true }),
    ];
    const summary = summarizeFoods(meals, reactions);
    for (const foodId of [FOOD, OTHER]) {
      const evidence = foodEvidence(foodId, meals, reactions, []);
      expect(summary.get(foodId)).toEqual({ n: evidence.n, m: evidence.linked.length });
    }
  });
});
