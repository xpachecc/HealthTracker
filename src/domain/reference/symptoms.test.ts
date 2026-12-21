import { describe, expect, it } from 'vitest';
import { SYMPTOM_CODES, groupOf, isVomiting, revealsLocation } from './symptoms';

describe('symptom reference helpers (spec 005 §Data, AC20, AC21)', () => {
  it('groupOf: built-in codes by their group; custom:<id> by the custom symptom; unknown → undefined', () => {
    expect(groupOf('upper_gi.vomiting')).toBe('upper_gi');
    expect(groupOf('pain_site.bleeding')).toBe('pain_site');
    expect(groupOf('systemic.fever')).toBe('systemic');
    const custom = [
      { id: '6f5e4d3c-2b1a-4098-8776-655443322110', group: 'lower_gi' as const },
      { id: '7a6b5c4d-3e2f-4a1b-8c9d-0e1f2a3b4c5d', group: 'pain_site' as const },
    ];
    expect(groupOf('custom:6f5e4d3c-2b1a-4098-8776-655443322110', custom)).toBe('lower_gi');
    expect(groupOf('custom:7a6b5c4d-3e2f-4a1b-8c9d-0e1f2a3b4c5d', custom)).toBe('pain_site');
    expect(groupOf('custom:00000000-0000-4000-8000-000000000000', custom)).toBeUndefined();
    expect(groupOf('custom:6f5e4d3c-2b1a-4098-8776-655443322110')).toBeUndefined();
    expect(groupOf('lower_gi.gurgling')).toBeUndefined();
  });

  it('revealsLocation: belly pain, incision pain, bleeding only; isVomiting: vomiting only', () => {
    expect(SYMPTOM_CODES.filter(revealsLocation)).toEqual([
      'pain_site.abdominal_pain',
      'pain_site.incision_pain',
      'pain_site.bleeding',
    ]);
    expect(revealsLocation('custom:6f5e4d3c-2b1a-4098-8776-655443322110')).toBe(false);
    expect(SYMPTOM_CODES.filter(isVomiting)).toEqual(['upper_gi.vomiting']);
  });
});
