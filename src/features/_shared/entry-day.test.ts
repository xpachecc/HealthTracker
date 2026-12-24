import { describe, expect, it } from 'vitest';
import { localDateOf } from '../../domain/dates/local-date';
import { dayOfPath, savedElsewhere, startOn } from './entry-day';

const NOW = new Date('2026-10-25T01:30:20.000Z'); // Sat Oct 24, 8:30 PM Chicago
const TZ = 'America/Chicago';

describe('startOn (spec 016 FR-9)', () => {
  it('a past day starts at the current clock time on that day', () => {
    expect(startOn('2026-10-20', NOW, TZ).toISOString()).toBe('2026-10-21T01:30:20.000Z');
  });
  it('today, a later day and no day start now', () => {
    for (const day of ['2026-10-24', '2026-10-25', undefined]) expect(startOn(day, NOW, TZ)).toBe(NOW);
  });
  it('keeps the clock time and the day when the clocks change', () => {
    const now = new Date('2026-04-01T07:30:00.000Z'); // 2:30 AM Chicago, a time that Mar 8 skipped
    const skipped = startOn('2026-03-08', now, TZ);
    expect(localDateOf(skipped, TZ)).toBe('2026-03-08');
    // Winter time: one hour further from UTC, same clock time.
    expect(startOn('2026-03-07', now, TZ).toISOString()).toBe('2026-03-07T08:30:00.000Z');
  });
  it('uses the zone, not UTC, for the day', () => {
    expect(localDateOf(startOn('2026-10-23', NOW, 'Pacific/Auckland'), 'Pacific/Auckland')).toBe('2026-10-23');
  });
});

describe('dayOfPath and savedElsewhere', () => {
  it('reads only a real Journal day', () => {
    expect(dayOfPath('/journal/2026-10-23')).toBe('2026-10-23');
    for (const path of ['/journal', '/journal/2026-02-30', '/journal/x', '/today']) expect(dayOfPath(path)).toBeUndefined();
  });
  it('is set only when the entry went to another day', () => {
    expect(savedElsewhere('2026-10-23', '2026-10-23')).toBeNull();
    expect(savedElsewhere(undefined, '2026-10-23')).toBeNull();
    expect(savedElsewhere('2026-10-23', '2026-10-24')).toEqual({ savedOn: '2026-10-24' });
  });
});
