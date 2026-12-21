// Spec 004 T30 (AC35): explicit links only (D18), 0 % not an exposure, deleted rows ignored, by stage.
import { describe, expect, it } from 'vitest';
import { buildDietStageEntry } from '../../test/factories/diet-stage-entry';
import { buildMeal, buildMealItem } from '../../test/factories/meal';
import { buildNotFoodRelatedReaction, buildReaction } from '../../test/factories/reaction';
import { exposureCounts, foodEvidence, indexLinkedReactions, isFollowedBy, type EvidenceReaction } from './exposures';

const FOOD = '9a3e5c1d-2b4f-4c6a-8e7d-0f1a2b3c4d5e';
const OTHER = '7b7b7b7b-7b7b-47b7-87b7-7b7b7b7b7b7b';
const mealId = (i: number) => `10000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
const reactionId = (i: number) => `20000000-0000-4000-8000-${String(i).padStart(12, '0')}`;

/** Meal i eaten on 2026-10-(i+1) at 17:00Z. */
function meal(
  i: number,
  items = [buildMealItem({ id: mealId(100 + i), foodId: FOOD })],
  extra: Parameters<typeof buildMeal>[0] = {},
) {
  const day = String(i + 1).padStart(2, '0');
  return buildMeal({
    id: mealId(i),
    eatenAt: `2026-10-${day}T17:00:00.000Z`,
    localDate: `2026-10-${day}`,
    items,
    ...extra,
  });
}
const reaction = (i: number, mealIds: string[], extra: Partial<EvidenceReaction> = {}): EvidenceReaction => ({
  id: reactionId(i),
  mealIds,
  notFoodRelated: mealIds.length === 0,
  ...extra,
});

describe('foodEvidence — AC35 fixture (T30)', () => {
  // 10 live meals with the food; meal 9 eaten at 0 %. Meals 2 and 5 are linked; meal 6 is followed within 6 h only by a
  // "Not food-related" reaction; a reaction at meal 7's time is linked to another meal only.
  const meals = [
    ...Array.from({ length: 9 }, (_, i) => meal(i)),
    meal(9, [buildMealItem({ id: mealId(109), foodId: FOOD, percentEaten: 0 })]),
    meal(20, [buildMealItem({ id: mealId(120), foodId: OTHER })]),
  ];
  const reactions = [
    reaction(1, [mealId(2)]),
    reaction(2, [mealId(5), mealId(20)]),
    reaction(3, [mealId(5)]),
    reaction(4, []), // not food-related, logged 2 h after meal 6
    reaction(5, [mealId(20)]), // inside meal 7's window but linked to another meal
  ];

  it('n = 9, k = 2, last eaten = newest exposure', () => {
    const evidence = foodEvidence(FOOD, meals, reactions, []);
    expect(evidence.n).toBe(9);
    expect(evidence.linked).toEqual([
      { mealId: mealId(5), reactionIds: [reactionId(2), reactionId(3)] },
      { mealId: mealId(2), reactionIds: [reactionId(1)] },
    ]);
    expect(evidence.lastEatenAt).toBe('2026-10-09T17:00:00.000Z');
    expect(evidence.byStage).toEqual([{ stageCode: 'none', n: 9, linked: 2 }]);
  });

  it('counts a meal once even with several items of the food', () => {
    const twoItems = meal(0, [
      buildMealItem({ id: mealId(200), foodId: FOOD }),
      buildMealItem({ id: mealId(201), foodId: FOOD, percentEaten: 0 }),
    ]);
    expect(foodEvidence(FOOD, [twoItems], [], []).n).toBe(1);
  });

  it('deleted meals and deleted reactions are ignored', () => {
    const deletedMeal = meal(30, undefined, { deletedAt: '2026-10-31T00:00:00.000Z' });
    const evidence = foodEvidence(
      FOOD,
      [meal(0), deletedMeal],
      [reaction(1, [mealId(30)]), reaction(2, [mealId(0)], { deletedAt: '2026-10-02T00:00:00.000Z' })],
      [],
    );
    expect(evidence).toEqual({
      n: 1,
      lastEatenAt: '2026-10-01T17:00:00.000Z',
      linked: [],
      byStage: [{ stageCode: 'none', n: 1, linked: 0 }],
    });
  });

  it('a malformed not-food-related reaction carrying meal ids never counts', () => {
    expect(foodEvidence(FOOD, [meal(0)], [reaction(1, [mealId(0)], { notFoodRelated: true })], []).linked).toEqual([]);
  });

  it('no exposures → n 0, no lastEatenAt', () => {
    expect(foodEvidence(FOOD, [], [], [])).toEqual({ n: 0, linked: [], byStage: [] });
  });
});

describe('foodEvidence — by stage', () => {
  it('uses the stage open at each eatenAt (deleted entries ignored), in stage order with none last', () => {
    const entries = [
      buildDietStageEntry({
        id: mealId(901),
        stageCode: 'soft',
        startedAt: '2026-10-03T05:00:00.000Z',
        endedAt: '2026-10-06T05:00:00.000Z',
        direction: 'start',
      }),
      buildDietStageEntry({
        id: mealId(902),
        stageCode: 'pureed',
        startedAt: '2026-10-06T05:00:00.000Z',
        direction: 'regress',
      }),
      buildDietStageEntry({
        id: mealId(903),
        stageCode: 'regular',
        startedAt: '2026-10-01T05:00:00.000Z',
        endedAt: '2026-10-03T05:00:00.000Z',
        direction: 'start',
        deletedAt: '2026-10-04T00:00:00.000Z',
      }),
    ];
    const meals = Array.from({ length: 8 }, (_, i) => meal(i)); // Oct 1–8
    const evidence = foodEvidence(FOOD, meals, [reaction(1, [mealId(3)]), reaction(2, [mealId(7)])], entries);
    expect(evidence.byStage).toEqual([
      { stageCode: 'pureed', n: 3, linked: 1 },
      { stageCode: 'soft', n: 3, linked: 1 },
      { stageCode: 'none', n: 2, linked: 0 },
    ]);
  });
});

describe('isFollowedBy', () => {
  it('explicit links only; not-food-related, deleted reactions and deleted meals never count', () => {
    const index = indexLinkedReactions([
      reaction(1, [mealId(1)]),
      reaction(2, []),
      reaction(3, [mealId(2)], { deletedAt: '2026-10-05T00:00:00.000Z' }),
    ]);
    expect(isFollowedBy(meal(1), index)).toBe(true);
    expect(isFollowedBy(meal(2), index)).toBe(false);
    expect(isFollowedBy(meal(3), index)).toBe(false);
    expect(isFollowedBy(meal(1, undefined, { deletedAt: '2026-10-05T00:00:00.000Z' }), index)).toBe(false);
  });

  it('filters a hand-built index too', () => {
    const index = new Map([[mealId(1), [reaction(9, [mealId(1)], { notFoodRelated: true })]]]);
    expect(isFollowedBy(meal(1), index)).toBe(false);
  });
});

describe('spec 005 T37 (AC37): a linked meal deleted later', () => {
  it('foodEvidence ignores the deleted meal while the stored Reaction keeps its mealIds', () => {
    const stored = buildReaction({ id: reactionId(50), mealIds: [mealId(1), mealId(2)] });
    const meals = [meal(1, undefined, { deletedAt: '2026-10-10T00:00:00.000Z' }), meal(2)];
    const evidence = foodEvidence(FOOD, meals, [stored], []);
    expect(evidence.n).toBe(1);
    expect(evidence.linked).toEqual([{ mealId: mealId(2), reactionIds: [reactionId(50)] }]);
    expect(stored.mealIds).toEqual([mealId(1), mealId(2)]);
    expect(foodEvidence(FOOD, [meals[0] ?? meal(1)], [stored], []).linked).toEqual([]);
  });

  it('real Reaction rows satisfy the evidence contract (not-food-related never counts)', () => {
    const linked = buildReaction({ id: reactionId(51), mealIds: [mealId(3)] });
    const notFood = buildNotFoodRelatedReaction({ id: reactionId(52) });
    expect(foodEvidence(FOOD, [meal(3)], [linked, notFood], []).linked).toEqual([
      { mealId: mealId(3), reactionIds: [reactionId(51)] },
    ]);
  });
});

describe('exposureCounts (spec 007 times_eaten)', () => {
  it('counts live meals with the food eaten (percentEaten absent or > 0), once per meal', () => {
    const food = '0c000000-0000-4000-8000-000000000001';
    const other = '0c000000-0000-4000-8000-000000000002';
    const meals = [
      buildMeal({ id: '0d000000-0000-4000-8000-000000000001', items: [buildMealItem({ foodId: food })] }),
      buildMeal({
        id: '0d000000-0000-4000-8000-000000000002',
        items: [
          buildMealItem({ id: '0e000000-0000-4000-8000-000000000001', foodId: food, percentEaten: 0 }),
          buildMealItem({ id: '0e000000-0000-4000-8000-000000000002', foodId: food, percentEaten: 50 }),
          buildMealItem({ id: '0e000000-0000-4000-8000-000000000003', foodId: other, percentEaten: 0 }),
        ],
      }),
      buildMeal({ id: '0d000000-0000-4000-8000-000000000003', items: [buildMealItem({ foodId: food })], deletedAt: '2026-10-25T00:00:00.000Z' }),
    ];
    const counts = exposureCounts(meals);
    expect(counts.get(food)).toBe(2);
    expect(counts.get(food)).toBe(foodEvidence(food, meals, [], []).n);
    expect(counts.has(other)).toBe(false);
  });
});
