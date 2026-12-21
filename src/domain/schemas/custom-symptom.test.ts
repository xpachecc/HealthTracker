import { describe, expect, it } from 'vitest';
import { buildCustomSymptom } from '../../test/factories/custom-symptom';
import { CustomSymptomSchema } from './custom-symptom';

const valid = buildCustomSymptom();
const parses = (input: Record<string, unknown>) => CustomSymptomSchema.safeParse({ ...valid, ...input }).success;

describe('CustomSymptomSchema (DATA_MODEL §3.8, spec 005 B8)', () => {
  it('factory builds a valid row', () => {
    expect(valid).toMatchObject({ name: 'Gurgling', nameKey: 'gurgling', group: 'lower_gi' });
  });

  it('is strict', () => {
    expect(parses({ extra: true })).toBe(false);
  });

  it('name is trimmed, 1–60 chars', () => {
    expect(CustomSymptomSchema.parse({ ...valid, name: '  Gurgling ' }).name).toBe('Gurgling');
    expect(parses({ name: '' })).toBe(false);
    expect(parses({ name: '   ' })).toBe(false);
    expect(parses({ name: 'x'.repeat(60) })).toBe(true);
    expect(parses({ name: 'x'.repeat(61) })).toBe(false);
  });

  it('nameKey is required and non-empty', () => {
    expect(parses({ nameKey: '' })).toBe(false);
  });

  it('group is one of the four symptom groups', () => {
    for (const group of ['upper_gi', 'lower_gi', 'pain_site', 'systemic']) expect(parses({ group })).toBe(true);
    expect(parses({ group: 'custom' })).toBe(false);
  });
});
