import { describe, expect, it } from 'vitest';
import { OSTOMY_CONSISTENCY_CHIPS } from '../../domain/reference/ostomy';
import { ostomyStrings } from './strings';

describe('ostomy output reference and labels (spec 006 AC13, ADR-0013)', () => {
  it('consistency codes and labels in chip order (codes are a persistent contract)', () => {
    expect(OSTOMY_CONSISTENCY_CHIPS.map((code) => `${code} = ${ostomyStrings.consistency[code]}`)).toEqual([
      'liquid = Watery',
      'thick_liquid = Thick liquid',
      'paste = Paste-like',
      'formed = Formed',
    ]);
  });

  it('offers no "Not sure" entry (D18)', () => {
    expect(Object.values(ostomyStrings.consistency).filter((label) => /not\s+sure|unknown/i.test(label))).toEqual([]);
    expect(OSTOMY_CONSISTENCY_CHIPS).toHaveLength(4);
  });
});
