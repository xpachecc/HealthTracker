// Spec 004 T1 (AC1): time-of-day boundaries.
import { describe, expect, it } from 'vitest';
import { defaultMealType } from './default-meal-type';

describe('defaultMealType (T1)', () => {
  it.each([
    ['00:00', 'snack'],
    ['04:59', 'snack'],
    ['05:00', 'breakfast'],
    ['10:29', 'breakfast'],
    ['10:30', 'lunch'],
    ['12:40', 'lunch'],
    ['14:29', 'lunch'],
    ['14:30', 'snack'],
    ['16:59', 'snack'],
    ['17:00', 'dinner'],
    ['20:59', 'dinner'],
    ['21:00', 'snack'],
    ['23:59', 'snack'],
  ] as const)('%s → %s', (time, type) => {
    expect(defaultMealType(time)).toBe(type);
  });

  it('rejects malformed times', () => {
    for (const time of ['24:00', '9:00', '12:60', '', 'noon'])
      expect(() => defaultMealType(time), time).toThrow(RangeError);
  });
});
