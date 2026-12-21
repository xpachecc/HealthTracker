// Spec 004 §B12 (AC3, AC4): repeat copy and the "Repeat yesterday's <type>" candidate.
import { describe, expect, it } from 'vitest';
import { buildMeal, buildMealItem } from '../../test/factories/meal';
import { copyMealForRepeat, repeatCandidate } from './repeat';

const ITEM_A = '11111111-1111-4111-8111-111111111111';
const ITEM_B = '22222222-2222-4222-8222-222222222222';
const FOOD_B = '33333333-3333-4333-8333-333333333333';

function sequentialIds(...ids: string[]) {
  let i = 0;
  return { uuid: () => ids[i++] ?? 'exhausted' };
}

describe('copyMealForRepeat', () => {
  const source = buildMeal({
    mealType: 'lunch',
    notes: 'felt fine',
    items: [
      buildMealItem({ id: ITEM_A, brand: 'Swanson', percentEaten: 50, proteinG: 3, fiberG: 1 }),
      buildMealItem({
        id: ITEM_B,
        foodId: FOOD_B,
        foodName: 'Ice pop',
        unit: 'piece',
        mlPerUnit: 60,
        preparation: 'other',
        preparationOther: 'Frozen',
      }),
    ],
  });
  const now = new Date('2026-10-25T17:41:00.000Z');
  const NEW_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const NEW_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

  it('copies every item field with new item ids', () => {
    const copy = copyMealForRepeat(source, sequentialIds(NEW_1, NEW_2), now);
    expect(copy.items.map((item) => item.id)).toEqual([NEW_1, NEW_2]);
    copy.items.forEach((item, index) => {
      const original = source.items[index];
      expect(item.id).not.toBe(original?.id);
      expect({ ...item, id: original?.id }).toEqual(original);
    });
  });

  it('takes mealType from the source, eatenAt = now, and drops notes', () => {
    const copy = copyMealForRepeat(source, sequentialIds(NEW_1, NEW_2), now);
    expect(copy).toEqual({ eatenAt: '2026-10-25T17:41:00.000Z', mealType: 'lunch', items: copy.items });
    expect(copy).not.toHaveProperty('notes');
  });

  it('does not mutate the source', () => {
    const before = structuredClone(source);
    copyMealForRepeat(source, sequentialIds(NEW_1, NEW_2), now);
    expect(source).toEqual(before);
  });
});

describe('repeatCandidate', () => {
  const lunch = (id: string, localDate: string, eatenAt: string, extra: Record<string, unknown> = {}) =>
    buildMeal({ id, localDate, eatenAt, mealType: 'lunch', ...extra });
  const A = 'a0000000-0000-4000-8000-000000000001';
  const B = 'a0000000-0000-4000-8000-000000000002';
  const C = 'a0000000-0000-4000-8000-000000000003';
  const D = 'a0000000-0000-4000-8000-000000000004';

  it('returns the latest live meal on today − 1 with that type', () => {
    const meals = [
      lunch(A, '2026-10-24', '2026-10-24T17:00:00.000Z'),
      lunch(B, '2026-10-24', '2026-10-24T18:30:00.000Z'),
      lunch(C, '2026-10-25', '2026-10-25T17:00:00.000Z'),
      buildMeal({ id: D, localDate: '2026-10-24', eatenAt: '2026-10-24T19:00:00.000Z', mealType: 'snack' }),
    ];
    expect(repeatCandidate(meals, '2026-10-25', 'lunch')?.id).toBe(B);
    expect(repeatCandidate(meals, '2026-10-25', 'snack')?.id).toBe(D);
  });

  it('ignores deleted meals and returns undefined when none (chip hidden)', () => {
    const meals = [lunch(A, '2026-10-24', '2026-10-24T17:00:00.000Z', { deletedAt: '2026-10-24T20:00:00.000Z' })];
    expect(repeatCandidate(meals, '2026-10-25', 'lunch')).toBeUndefined();
    expect(repeatCandidate([], '2026-10-25', 'dinner')).toBeUndefined();
  });

  it('handles month, year and leap-day boundaries', () => {
    expect(repeatCandidate([lunch(A, '2026-10-31', '2026-10-31T17:00:00.000Z')], '2026-11-01', 'lunch')?.id).toBe(A);
    expect(repeatCandidate([lunch(A, '2025-12-31', '2025-12-31T17:00:00.000Z')], '2026-01-01', 'lunch')?.id).toBe(A);
    expect(repeatCandidate([lunch(A, '2028-02-29', '2028-02-29T17:00:00.000Z')], '2028-03-01', 'lunch')?.id).toBe(A);
  });
});
