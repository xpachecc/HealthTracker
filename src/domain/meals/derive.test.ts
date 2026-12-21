import { describe, expect, it } from 'vitest';
import { mealFoodIds, mealLocalDate } from './derive';

describe('mealFoodIds', () => {
  it('is the distinct food ids in first-appearance order', () => {
    expect(mealFoodIds([{ foodId: 'b' }, { foodId: 'a' }, { foodId: 'b' }])).toEqual(['b', 'a']);
    expect(mealFoodIds([])).toEqual([]);
  });
});

describe('mealLocalDate (B13 midnight, DST)', () => {
  it('a 23:50 snack stays on its local day', () => {
    expect(mealLocalDate('2026-10-25T04:50:00.000Z', 'America/Chicago')).toBe('2026-10-24');
    expect(mealLocalDate('2026-10-25T05:00:00.000Z', 'America/Chicago')).toBe('2026-10-25');
  });

  it('uses the entry zone across the fall-back night', () => {
    // 2026-11-01 01:30 CDT and 01:30 CST are both on Nov 1; 23:30 CST on Nov 1 is 05:30Z on Nov 2.
    expect(mealLocalDate('2026-11-01T06:30:00.000Z', 'America/Chicago')).toBe('2026-11-01');
    expect(mealLocalDate('2026-11-01T07:30:00.000Z', 'America/Chicago')).toBe('2026-11-01');
    expect(mealLocalDate('2026-11-02T05:30:00.000Z', 'America/Chicago')).toBe('2026-11-01');
    expect(mealLocalDate('2026-11-02T05:30:00.000Z', 'Europe/Berlin')).toBe('2026-11-02');
  });
});
