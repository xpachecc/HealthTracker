import { describe, expect, it } from 'vitest';
import { localDateOf } from './local-date';

describe('localDateOf', () => {
  it('derives the local date across midnight', () => {
    // America/Chicago is UTC−5 in October (CDT).
    expect(localDateOf('2026-10-24T04:59:59.999Z', 'America/Chicago')).toBe('2026-10-23');
    expect(localDateOf('2026-10-24T05:00:00.000Z', 'America/Chicago')).toBe('2026-10-24');
  });

  it('accepts a Date', () => {
    expect(localDateOf(new Date('2026-10-24T22:30:00.000Z'), 'Europe/Berlin')).toBe('2026-10-25');
  });

  it('handles the spring-forward DST day (23 hours)', () => {
    // America/New_York: 2026-03-08 02:00 EST → 03:00 EDT.
    expect(localDateOf('2026-03-08T04:59:59.999Z', 'America/New_York')).toBe('2026-03-07');
    expect(localDateOf('2026-03-08T05:00:00.000Z', 'America/New_York')).toBe('2026-03-08');
    expect(localDateOf('2026-03-09T03:59:59.999Z', 'America/New_York')).toBe('2026-03-08');
    expect(localDateOf('2026-03-09T04:00:00.000Z', 'America/New_York')).toBe('2026-03-09');
  });

  it('handles the fall-back DST day (25 hours), including the repeated hour', () => {
    // America/New_York: 2026-11-01 02:00 EDT → 01:00 EST; 01:30 occurs twice.
    expect(localDateOf('2026-11-01T05:30:00.000Z', 'America/New_York')).toBe('2026-11-01');
    expect(localDateOf('2026-11-01T06:30:00.000Z', 'America/New_York')).toBe('2026-11-01');
    expect(localDateOf('2026-11-02T04:59:59.999Z', 'America/New_York')).toBe('2026-11-01');
    expect(localDateOf('2026-11-02T05:00:00.000Z', 'America/New_York')).toBe('2026-11-02');
  });

  it('uses the entry zone, not UTC, near the date line', () => {
    expect(localDateOf('2026-10-24T12:00:00.000Z', 'Pacific/Auckland')).toBe('2026-10-25');
    expect(localDateOf('2026-10-24T12:00:00.000Z', 'Pacific/Honolulu')).toBe('2026-10-24');
  });

  it('rejects an invalid instant', () => {
    expect(() => localDateOf('not-a-date', 'UTC')).toThrow(RangeError);
  });
});
