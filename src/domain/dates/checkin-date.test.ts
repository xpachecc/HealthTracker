// Spec 006 T31 unit part (AC31, B3): route date resolution with a fixed clock and zone.
import { describe, expect, it } from 'vitest';
import { resolveCheckInDate, type TodaySource } from './checkin-date';

// 2026-10-25 03:30 UTC is still Oct 24 in Chicago (22:30 CDT).
const clock: TodaySource = { now: () => new Date('2026-10-25T03:30:00.000Z'), tz: () => 'America/Chicago' };

describe('resolveCheckInDate (T31)', () => {
  it('today (in clock.tz) is used as is', () => {
    expect(resolveCheckInDate('2026-10-24', clock)).toEqual({ date: '2026-10-24', redirect: false });
  });

  it('past dates have no lower bound', () => {
    expect(resolveCheckInDate('2026-10-23', clock)).toEqual({ date: '2026-10-23', redirect: false });
    expect(resolveCheckInDate('2019-01-01', clock)).toEqual({ date: '2019-01-01', redirect: false });
  });

  it('future dates redirect to today (UTC date already Oct 25 does not count as today in Chicago)', () => {
    expect(resolveCheckInDate('2026-10-25', clock)).toEqual({ date: '2026-10-24', redirect: true });
    expect(resolveCheckInDate('2030-01-01', clock)).toEqual({ date: '2026-10-24', redirect: true });
  });

  it('invalid or missing values redirect to today', () => {
    for (const value of ['2026-02-30', '2026-13-01', 'today', '24-10-2026', '2026-10-24T00:00', '', undefined]) {
      expect(resolveCheckInDate(value, clock)).toEqual({ date: '2026-10-24', redirect: true });
    }
  });

  it('today follows the zone: the same instant is Oct 25 in Tokyo', () => {
    const tokyo: TodaySource = { now: clock.now, tz: () => 'Asia/Tokyo' };
    expect(resolveCheckInDate('2026-10-25', tokyo)).toEqual({ date: '2026-10-25', redirect: false });
  });
});
