import { describe, expect, it } from 'vitest';
import { PREPARATION_CODES } from '../../domain/reference/preparations';
import { mealStrings } from './strings';

describe('meal strings (ADR-0013)', () => {
  it('every preparation code has a non-empty label, in chip order with "As is" first', () => {
    expect(Object.keys(mealStrings.preparation)).toEqual([...PREPARATION_CODES]);
    for (const code of PREPARATION_CODES) expect(mealStrings.preparation[code].trim()).not.toBe('');
    expect(mealStrings.preparation.as_is).toBe('As is');
  });
});
