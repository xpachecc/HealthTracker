import { describe, expect, it } from 'vitest';
import { calendarDaysBetween } from './day-diff';
import { localDateOf } from './local-date';

describe('calendarDaysBetween', () => {
  it('counts calendar days between two dates', () => {
    expect(calendarDaysBetween('2026-10-12', '2026-10-24')).toBe(12);
    expect(calendarDaysBetween('2026-10-17', '2026-10-24')).toBe(7);
  });

  it('is 0 on the same day and negative when the second date is earlier', () => {
    expect(calendarDaysBetween('2026-10-24', '2026-10-24')).toBe(0);
    expect(calendarDaysBetween('2026-10-25', '2026-10-24')).toBe(-1);
  });

  it('crosses month and year ends', () => {
    expect(calendarDaysBetween('2026-10-31', '2026-11-01')).toBe(1);
    expect(calendarDaysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(calendarDaysBetween('2026-01-01', '2027-01-01')).toBe(365);
  });

  it('handles leap day 2028-02-29', () => {
    expect(calendarDaysBetween('2028-02-28', '2028-03-01')).toBe(2);
    expect(calendarDaysBetween('2028-02-29', '2028-03-01')).toBe(1);
    expect(calendarDaysBetween('2028-02-29', '2029-02-28')).toBe(365);
    expect(calendarDaysBetween('2027-02-28', '2027-03-01')).toBe(1);
  });

  it('spans DST transition dates without a 23/25-hour drift', () => {
    // America/New_York: 2026-03-08 (spring forward), 2026-11-01 (fall back).
    expect(calendarDaysBetween('2026-03-07', '2026-03-09')).toBe(2);
    expect(calendarDaysBetween('2026-10-31', '2026-11-02')).toBe(2);
    // Europe/London: 2026-03-29 (spring forward), 2026-10-25 (fall back).
    expect(calendarDaysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(calendarDaysBetween('2026-10-24', '2026-10-26')).toBe(2);
  });

  it('rejects malformed or impossible dates', () => {
    expect(() => calendarDaysBetween('2026-02-30', '2026-03-01')).toThrow(RangeError);
    expect(() => calendarDaysBetween('2026-10-12', '24/10/2026')).toThrow(RangeError);
  });
});

describe('today via localDateOf + calendarDaysBetween (AC27)', () => {
  it('America/New_York: just after midnight following spring-forward counts the new day', () => {
    // 2026-03-09 00:30 EDT; only 47.5 h after 2026-03-07 00:00 EST, still 2 calendar days.
    const today = localDateOf('2026-03-09T04:30:00.000Z', 'America/New_York');
    expect(today).toBe('2026-03-09');
    expect(calendarDaysBetween('2026-03-07', today)).toBe(2);
  });

  it('America/New_York: late evening after fall-back stays on the same day', () => {
    // 2026-11-01 23:30 EST (a 25-hour day).
    const today = localDateOf('2026-11-02T04:30:00.000Z', 'America/New_York');
    expect(today).toBe('2026-11-01');
    expect(calendarDaysBetween('2026-10-31', today)).toBe(1);
  });

  it('Europe/London: spring-forward and fall-back days', () => {
    const afterSpring = localDateOf('2026-03-29T23:30:00.000Z', 'Europe/London'); // 00:30 BST on 03-30
    expect(afterSpring).toBe('2026-03-30');
    expect(calendarDaysBetween('2026-03-28', afterSpring)).toBe(2);
    const fallBackEvening = localDateOf('2026-10-25T23:30:00.000Z', 'Europe/London'); // 23:30 GMT on 10-25
    expect(fallBackEvening).toBe('2026-10-25');
    expect(calendarDaysBetween('2026-10-24', fallBackEvening)).toBe(1);
  });

  it('travel: the same instant gives each zone its own local today', () => {
    const instant = '2026-10-24T12:00:00.000Z';
    const auckland = localDateOf(instant, 'Pacific/Auckland'); // 2026-10-25 01:00 NZDT
    const losAngeles = localDateOf(instant, 'America/Los_Angeles'); // 2026-10-24 05:00 PDT
    expect(auckland).toBe('2026-10-25');
    expect(losAngeles).toBe('2026-10-24');
    expect(calendarDaysBetween('2026-10-12', auckland)).toBe(13);
    expect(calendarDaysBetween('2026-10-12', losAngeles)).toBe(12);
  });
});
