import { describe, expect, it } from 'vitest';
import { periodDays } from './duration';

const TZ = 'America/Chicago';
const NOW = new Date('2026-10-24T13:05:00.000Z'); // Oct 24, 08:05 local

describe('periodDays (AC7, AC15)', () => {
  it('open entry started Oct 18 with today Oct 24 → 6', () => {
    expect(periodDays({ startedAt: '2026-10-18T05:00:00.000Z' }, NOW, TZ)).toBe(6);
  });

  it('closed entry Oct 14 – Oct 18 → 4', () => {
    expect(periodDays({ startedAt: '2026-10-14T05:00:00.000Z', endedAt: '2026-10-18T05:00:00.000Z' }, NOW, TZ)).toBe(4);
  });

  it('same-day period → 0 (closed and open)', () => {
    expect(periodDays({ startedAt: '2026-10-20T14:00:00.000Z', endedAt: '2026-10-20T20:00:00.000Z' }, NOW, TZ)).toBe(0);
    expect(periodDays({ startedAt: '2026-10-24T13:00:00.000Z' }, NOW, TZ)).toBe(0);
  });

  it('counts calendar days in the given zone, across a DST change', () => {
    // Oct 31 00:00 CDT → Nov 2 00:00 CST: 2 calendar days (49 hours).
    expect(periodDays({ startedAt: '2026-10-31T05:00:00.000Z', endedAt: '2026-11-02T06:00:00.000Z' }, NOW, TZ)).toBe(2);
    // 23:30 local on Oct 20 → 00:30 local Oct 21 is 1 calendar day though only an hour long.
    expect(periodDays({ startedAt: '2026-10-21T04:30:00.000Z', endedAt: '2026-10-21T05:30:00.000Z' }, NOW, TZ)).toBe(1);
  });
});
