import { describe, expect, it } from 'vitest';
import { BRISTOL_TYPES, isBristolType } from '../../domain/reference/bristol';
import { dailyHealthStrings } from './strings';

const NOT_SURE = /not\s+sure|unknown|don.t\s+know/i;

describe('daily-health reference content and labels (spec 006 B4, AC4, AC9, AC11, ADR-0013)', () => {
  it('Bristol types 1–7 with the B4 plain descriptions, in order', () => {
    expect(BRISTOL_TYPES.map((type) => `${type} = ${dailyHealthStrings.bristol[type]}`)).toEqual([
      '1 = Separate hard lumps',
      '2 = Lumpy and sausage-shaped',
      '3 = Sausage-shaped with cracks',
      '4 = Smooth, soft, sausage-shaped',
      '5 = Soft blobs with clear edges',
      '6 = Mushy, fluffy pieces',
      '7 = Watery, no solid pieces',
    ]);
    expect(Object.keys(dailyHealthStrings.bristol)).toHaveLength(7);
    expect([0, 1, 7, 8, 4.5].map(isBristolType)).toEqual([false, true, true, false, false]);
  });

  it('sleep quality labels map 1–4 to Poor · Fair · Good · Very good (DM-006-1)', () => {
    expect(dailyHealthStrings.sleepQuality).toEqual({ 1: 'Poor', 2: 'Fair', 3: 'Good', 4: 'Very good' });
  });

  it('scale anchors: positive "0 Very low … 10 Very good"; pain "0 No pain … 10 Worst imaginable"', () => {
    expect(dailyHealthStrings.anchors).toEqual({
      positive: { low: '0 = Very low', high: '10 = Very good' },
      pain: { low: '0 = No pain', high: '10 = Worst imaginable' },
    });
  });

  it('offers no "Not sure" entries (D18: optional questions are left unanswered)', () => {
    const labels = [...Object.values(dailyHealthStrings.bristol), ...Object.values(dailyHealthStrings.sleepQuality)];
    expect(labels.filter((label) => NOT_SURE.test(label))).toEqual([]);
  });

  it('T33 copy part: no daily-health string mentions a missed day (AC33)', () => {
    const text = JSON.stringify(dailyHealthStrings, (_key, value: unknown) =>
      typeof value === 'function' ? String(value) : value,
    );
    expect(text).not.toMatch(/miss/i);
  });
});
