import { describe, expect, it } from 'vitest';
import { STAGE_CODES, stageOrder } from '../reference/diet-stages';
import { deriveDirection } from './direction';

describe('deriveDirection (AC10)', () => {
  it('is start without a predecessor', () => {
    for (const next of STAGE_CODES) expect(deriveDirection(undefined, next)).toBe('start');
  });

  const pairs = STAGE_CODES.flatMap((prev) => STAGE_CODES.map((next) => [prev, next] as const));

  it('covers all 49 pairs', () => {
    expect(pairs).toHaveLength(49);
  });

  it.each(pairs)('%s → %s', (prev, next) => {
    const expected =
      stageOrder(next) > stageOrder(prev) ? 'advance' : stageOrder(next) < stageOrder(prev) ? 'regress' : 'change';
    expect(deriveDirection(prev, next)).toBe(expected);
  });

  it('examples: soft → pureed regress, pureed → soft advance, soft → soft change, npo → regular advance', () => {
    expect(deriveDirection('soft', 'pureed')).toBe('regress');
    expect(deriveDirection('pureed', 'soft')).toBe('advance');
    expect(deriveDirection('soft', 'soft')).toBe('change');
    expect(deriveDirection('npo', 'regular')).toBe('advance');
    expect(deriveDirection('regular', 'npo')).toBe('regress');
  });
});
