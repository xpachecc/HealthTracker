// Spec 004 T14 (AC13) and `toMl` per unit (AC42, DATA_MODEL §1.3).
import { describe, expect, it } from 'vitest';
import { QUANTITY_UNITS } from '../reference/units';
import { parseQuantity, toMl } from './convert';

describe('parseQuantity (T14)', () => {
  it('parses fractions, decimals and glyphs', () => {
    expect(parseQuantity('1/2')).toBe(0.5);
    expect(parseQuantity('1.5')).toBe(1.5);
    expect(parseQuantity('¾')).toBe(0.75);
    expect(parseQuantity('½')).toBe(0.5);
    expect(parseQuantity('¼')).toBe(0.25);
    expect(parseQuantity('2')).toBe(2);
    expect(parseQuantity('.5')).toBe(0.5);
    expect(parseQuantity(' 3/4 ')).toBe(0.75);
    expect(parseQuantity('10000')).toBe(10_000);
  });

  it('rejects 0, negative, > 10,000 and non-numeric input', () => {
    for (const text of [
      '0',
      '0.0',
      '-1',
      '-0.5',
      'abc',
      '10001',
      '10000.5',
      '',
      ' ',
      '1/0',
      '0/4',
      '1,5',
      '1e3',
      '1 1/2',
      'Infinity',
      'NaN',
    ]) {
      expect(parseQuantity(text), JSON.stringify(text)).toBeNull();
    }
  });
});

describe('toMl', () => {
  it('converts volume units', () => {
    expect(toMl(1, 'cup')).toBe(240);
    expect(toMl(2, 'tbsp')).toBe(30);
    expect(toMl(3, 'tsp')).toBe(15);
    expect(toMl(8, 'fl_oz')).toBeCloseTo(236.588, 3);
    expect(toMl(250, 'ml')).toBe(250);
    expect(toMl(0.5, 'cup')).toBe(120);
  });

  it('returns null for mass and count units', () => {
    for (const unit of ['oz', 'g', 'piece', 'serving', 'bites', 'sips'] as const)
      expect(toMl(1, unit), unit).toBeNull();
  });

  it('covers every quantity unit', () => {
    const convertible = QUANTITY_UNITS.filter((unit) => toMl(1, unit) !== null);
    expect(convertible).toEqual(['cup', 'tbsp', 'tsp', 'fl_oz', 'ml']);
  });
});
