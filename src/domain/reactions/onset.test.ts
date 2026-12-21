import { describe, expect, it } from 'vitest';
import {
  DURATION_BUCKETS,
  bucketLabel,
  durationBucketOf,
  durationMinutesFor,
  formatMinutes,
  onsetFromMeals,
  relativeAgoLabel,
} from './onset';

const observedAt = '2026-10-24T18:55:00.000Z'; // 13:55 Chicago

describe('onsetFromMeals (AC18) — T18', () => {
  it('single meal: rounded minutes since eatenAt', () => {
    expect(onsetFromMeals(observedAt, [{ eatenAt: '2026-10-24T17:40:00.000Z' }])).toBe(75);
    expect(onsetFromMeals(observedAt, [{ eatenAt: '2026-10-24T17:39:30.001Z' }])).toBe(75);
    expect(onsetFromMeals(observedAt, [{ eatenAt: '2026-10-24T17:39:29.000Z' }])).toBe(76);
  });

  it('several meals: from the most recent selected meal, in any order', () => {
    const meals = [
      { eatenAt: '2026-10-24T13:30:00.000Z' },
      { eatenAt: '2026-10-24T17:40:00.000Z' },
      { eatenAt: '2026-10-24T16:15:00.000Z' },
    ];
    expect(onsetFromMeals(observedAt, meals)).toBe(75);
  });

  it('DST fall-back (America/Chicago, 2026-11-01): instant math, 01:30 CDT → 01:15 CST is 45 min (not negative)', () => {
    // 01:30 CDT = 06:30Z; the clock falls back at 02:00 CDT to 01:00 CST; 01:15 CST = 07:15Z.
    expect(onsetFromMeals('2026-11-01T07:15:00.000Z', [{ eatenAt: '2026-11-01T06:30:00.000Z' }])).toBe(45);
    // 23:45 CDT Oct 31 = 04:45Z; 01:15 CST Nov 1 = 07:15Z → 150 min even though the wall clock shows 1 h 30 min.
    expect(onsetFromMeals('2026-11-01T07:15:00.000Z', [{ eatenAt: '2026-11-01T04:45:00.000Z' }])).toBe(150);
  });

  it('DST spring-forward (America/Chicago, 2026-03-08): 01:30 CST → 03:30 CDT is 60 min', () => {
    expect(onsetFromMeals('2026-03-08T08:30:00.000Z', [{ eatenAt: '2026-03-08T07:30:00.000Z' }])).toBe(60);
  });

  it('not food-related (no meals): hidden → undefined', () => {
    expect(onsetFromMeals(observedAt, [])).toBeUndefined();
  });

  it('outside 0–10,080 minutes → undefined; the bounds themselves count', () => {
    expect(onsetFromMeals(observedAt, [{ eatenAt: observedAt }])).toBe(0);
    expect(onsetFromMeals(observedAt, [{ eatenAt: '2026-10-17T18:55:00.000Z' }])).toBe(10_080);
    expect(onsetFromMeals(observedAt, [{ eatenAt: '2026-10-17T18:54:00.000Z' }])).toBeUndefined();
    expect(onsetFromMeals(observedAt, [{ eatenAt: '2026-10-24T18:58:00.000Z' }])).toBeUndefined();
  });
});

describe('relative labels', () => {
  it('formatMinutes', () => {
    expect(formatMinutes(0)).toBe('0 min');
    expect(formatMinutes(45)).toBe('45 min');
    expect(formatMinutes(60)).toBe('1 h');
    expect(formatMinutes(75)).toBe('1 h 15 min');
    expect(formatMinutes(325)).toBe('5 h 25 min');
    expect(formatMinutes(1500)).toBe('25 h');
  });

  it('"1 h 15 min ago" from the meal to observedAt (AC2 card)', () => {
    expect(relativeAgoLabel('2026-10-24T17:40:00.000Z', observedAt)).toBe('1 h 15 min ago');
    expect(relativeAgoLabel('2026-11-01T06:30:00.000Z', '2026-11-01T07:15:00.000Z')).toBe('45 min ago');
  });
});

describe('duration buckets (AC19, B3) — T19', () => {
  it('chips store absent · 15 · 45 · 120 · 180', () => {
    expect(DURATION_BUCKETS.map((b) => [b.label, b.minutes])).toEqual([
      ['Still going', undefined],
      ['<30 min', 15],
      ['30–60 min', 45],
      ['1–3 h', 120],
      ['3 h+', 180],
    ]);
    expect(durationMinutesFor('still_going')).toBeUndefined();
    expect(durationMinutesFor('under_30')).toBe(15);
    expect(durationMinutesFor('from_30_to_60')).toBe(45);
    expect(durationMinutesFor('from_1_to_3_h')).toBe(120);
    expect(durationMinutesFor('over_3_h')).toBe(180);
  });

  it('bucketLabel shows the chip label for a representative value, else "about N min"', () => {
    expect(bucketLabel(undefined)).toBe('Still going');
    expect(bucketLabel(15)).toBe('<30 min');
    expect(bucketLabel(45)).toBe('30–60 min');
    expect(bucketLabel(120)).toBe('1–3 h');
    expect(bucketLabel(180)).toBe('3 h+');
    expect(bucketLabel(0)).toBe('about 0 min');
    expect(bucketLabel(20)).toBe('about 20 min');
    expect(bucketLabel(10_080)).toBe('about 10080 min');
  });

  it('durationBucketOf: undefined for a custom value', () => {
    expect(durationBucketOf(46)).toBeUndefined();
    expect(durationBucketOf(45)?.code).toBe('from_30_to_60');
  });
});
