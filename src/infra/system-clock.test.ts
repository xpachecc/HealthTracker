import { describe, expect, it } from 'vitest';
import { FixedClock } from '../test/utils/FixedClock';
import { cryptoIds } from './crypto-ids';
import { systemClock } from './system-clock';

describe('systemClock', () => {
  it('returns the resolved IANA time zone', () => {
    const tz = systemClock.tz();
    expect(tz).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
    expect(() => new Intl.DateTimeFormat(undefined, { timeZone: tz })).not.toThrow();
  });

  it('returns the current time', () => {
    const before = Date.now();
    const now = systemClock.now().getTime();
    expect(now).toBeGreaterThanOrEqual(before);
    expect(now).toBeLessThanOrEqual(Date.now());
  });
});

describe('cryptoIds', () => {
  it('generates distinct UUID v4 strings', () => {
    const a = cryptoIds.uuid();
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(cryptoIds.uuid()).not.toBe(a);
  });
});

describe('FixedClock', () => {
  it('stays fixed until advanced', () => {
    const clock = new FixedClock('2026-10-24T23:59:59.000Z', 'UTC');
    expect(clock.now().toISOString()).toBe('2026-10-24T23:59:59.000Z');
    expect(clock.now().toISOString()).toBe('2026-10-24T23:59:59.000Z');
    clock.advance(2_000);
    expect(clock.now().toISOString()).toBe('2026-10-25T00:00:01.000Z');
  });

  it('returns a new Date each call so callers cannot mutate it', () => {
    const clock = new FixedClock('2026-10-24T13:05:00.000Z');
    clock.now().setFullYear(2000);
    expect(clock.now().toISOString()).toBe('2026-10-24T13:05:00.000Z');
  });

  it('has a settable time zone and instant', () => {
    const clock = new FixedClock();
    clock.setTz('Europe/Berlin');
    clock.set('2027-01-01T00:00:00.000Z');
    expect(clock.tz()).toBe('Europe/Berlin');
    expect(clock.now().toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });
});
