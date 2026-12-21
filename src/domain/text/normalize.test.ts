import { describe, expect, it } from 'vitest';
import { normalize } from './normalize';

describe('normalize', () => {
  it('trims and lower-cases', () => {
    expect(normalize('  Lactose  ')).toBe('lactose');
    expect(normalize('SPICY FOOD')).toBe('spicy food');
  });

  it('strips diacritics, including precomposed and combining forms', () => {
    expect(normalize('Café')).toBe('cafe');
    expect(normalize('Café')).toBe('cafe');
    expect(normalize('Jalapeño Crème Brûlée')).toBe('jalapeno creme brulee');
  });

  it('makes case/diacritic variants equal', () => {
    expect(normalize('Café')).toBe(normalize('cafe'));
    expect(normalize('Lactose')).toBe(normalize('lactose'));
  });

  it('returns an empty string for blank input', () => {
    expect(normalize('   ')).toBe('');
  });
});
