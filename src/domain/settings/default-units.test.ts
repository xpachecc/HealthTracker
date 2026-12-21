import { describe, expect, it } from 'vitest';
import { defaultUnitsFor } from './default-units';

describe('defaultUnitsFor (AC26)', () => {
  it('uses US customary units for en-US', () => {
    expect(defaultUnitsFor('en-US')).toEqual({ weight: 'lb', temperature: 'f', fluid: 'fl_oz', distance: 'mi' });
  });

  it.each(['de-DE', 'en-GB', 'fr-CA', 'en'])('uses metric units for %s', (locale) => {
    expect(defaultUnitsFor(locale)).toEqual({ weight: 'kg', temperature: 'c', fluid: 'ml', distance: 'km' });
  });

  it('returns a fresh object each time', () => {
    const units = defaultUnitsFor('de-DE');
    units.weight = 'lb';
    expect(defaultUnitsFor('de-DE').weight).toBe('kg');
  });
});
