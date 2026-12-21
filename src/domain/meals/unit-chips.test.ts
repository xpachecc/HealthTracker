// Spec 004 §B4 (AC10): unit chips and stepper steps.
import { describe, expect, it } from 'vitest';
import { QUANTITY_UNITS } from '../reference/units';
import { stepFor, unitChips } from './unit-chips';

describe('unitChips (B4)', () => {
  it("returns the food's 4 most-used units by count", () => {
    expect(unitChips({ cup: 5, tbsp: 9, g: 1, piece: 3, ml: 2 }, {})).toEqual(['tbsp', 'cup', 'piece', 'ml']);
  });

  it('breaks ties by global usage', () => {
    expect(unitChips({ cup: 2, piece: 2, g: 2, ml: 2, tsp: 2 }, { ml: 10, g: 5, tsp: 1 })).toEqual([
      'ml',
      'g',
      'tsp',
      'cup',
    ]);
  });

  it('falls back to the global top 4 when the food has no history', () => {
    expect(unitChips({}, { serving: 1, fl_oz: 40, cup: 30, piece: 20, g: 10 })).toEqual(['fl_oz', 'cup', 'piece', 'g']);
  });

  it('fills missing chips from global usage, then canonical order, without duplicates', () => {
    expect(unitChips({ piece: 1 }, { cup: 3, piece: 9 })).toEqual(['piece', 'cup', 'tbsp', 'tsp']);
    expect(unitChips({}, {})).toEqual(QUANTITY_UNITS.slice(0, 4));
  });

  it('ignores zero counts', () => {
    expect(unitChips({ g: 0, ml: 1 }, {})[0]).toBe('ml');
  });
});

describe('stepFor (B4)', () => {
  it('uses ¼ for cup/serving/piece, 1 for bites/sips/tbsp/tsp/oz/fl_oz, 10 for g/ml', () => {
    expect(Object.fromEntries(QUANTITY_UNITS.map((unit) => [unit, stepFor(unit)]))).toEqual({
      cup: 0.25,
      tbsp: 1,
      tsp: 1,
      oz: 1,
      fl_oz: 1,
      g: 10,
      ml: 10,
      piece: 0.25,
      serving: 0.25,
      bites: 1,
      sips: 1,
    });
  });
});
