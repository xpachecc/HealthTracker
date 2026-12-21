// Spec 006 T8 unit part (AC8, B8): "Same as last" lookup window.
import { describe, expect, it } from 'vitest';
import { sameAsLastSleep, type SleepRow } from './same-as-last';

const D = '2026-10-24';
const r = (localDate: string, sleepHours?: number, deletedAt?: string): SleepRow => ({
  localDate,
  sleepHours,
  deletedAt,
});

describe('sameAsLastSleep (T8)', () => {
  it('picks the most recent earlier date with sleepHours', () => {
    expect(sameAsLastSleep([r('2026-10-20', 6), r('2026-10-23', 7.5), r('2026-10-21', 8)], D)).toEqual({
      localDate: '2026-10-23',
      sleepHours: 7.5,
    });
  });

  it('skips rows without sleepHours and soft-deleted rows', () => {
    expect(
      sameAsLastSleep([r('2026-10-23'), r('2026-10-22', 9, '2026-10-23T01:00:00.000Z'), r('2026-10-21', 6.5)], D),
    ).toEqual({ localDate: '2026-10-21', sleepHours: 6.5 });
  });

  it('window is [D − 7, D): D itself and later dates never count; D − 7 counts, D − 8 does not', () => {
    expect(sameAsLastSleep([r(D, 7), r('2026-10-25', 8)], D)).toBeUndefined();
    expect(sameAsLastSleep([r('2026-10-17', 6)], D)).toEqual({ localDate: '2026-10-17', sleepHours: 6 });
    expect(sameAsLastSleep([r('2026-10-16', 6)], D)).toBeUndefined();
  });

  it('0 hours is a value; no rows → undefined (chip hidden)', () => {
    expect(sameAsLastSleep([r('2026-10-23', 0)], D)).toEqual({ localDate: '2026-10-23', sleepHours: 0 });
    expect(sameAsLastSleep([], D)).toBeUndefined();
  });

  it('crosses month and DST boundaries by localDate only', () => {
    expect(sameAsLastSleep([r('2026-10-31', 7)], '2026-11-02')).toEqual({ localDate: '2026-10-31', sleepHours: 7 });
  });
});
