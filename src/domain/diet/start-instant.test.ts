import { describe, expect, it } from 'vitest';
import { editStartInstantFor, firstInstantOfLocalDay, startInstantFor } from './start-instant';

const CHICAGO = 'America/Chicago';
// 2026-10-24 08:05 in Chicago (CDT, UTC-5).
const NOW = new Date('2026-10-24T13:05:00.000Z');

describe('startInstantFor (AC12, AC14)', () => {
  it('today → now', () => {
    expect(startInstantFor('2026-10-24', NOW, CHICAGO)).toEqual({ ok: true, instant: '2026-10-24T13:05:00.000Z' });
  });

  it('past date in America/Chicago → 00:00 local', () => {
    expect(startInstantFor('2026-10-20', NOW, CHICAGO)).toEqual({ ok: true, instant: '2026-10-20T05:00:00.000Z' });
    // Before the 2026-03-08 spring-forward the offset is UTC-6.
    expect(startInstantFor('2026-03-01', NOW, CHICAGO)).toEqual({ ok: true, instant: '2026-03-01T06:00:00.000Z' });
  });

  it('DST-gap day (America/Sao_Paulo, 2018-11-04: 00:00 skipped) → first valid instant 01:00 local', () => {
    // Historical rule: clocks jumped from 00:00 (UTC-3) to 01:00 (UTC-2), so the day starts at 03:00Z.
    expect(startInstantFor('2018-11-04', NOW, 'America/Sao_Paulo')).toEqual({
      ok: true,
      instant: '2018-11-04T03:00:00.000Z',
    });
  });

  it('DST spring-forward night in Chicago (gap at 02:00, not midnight) → 00:00 local', () => {
    expect(firstInstantOfLocalDay('2026-03-08', CHICAGO)).toBe('2026-03-08T06:00:00.000Z');
  });

  it('future date → invalid', () => {
    expect(startInstantFor('2026-10-25', NOW, CHICAGO)).toEqual({ ok: false, reason: 'future' });
  });

  it('"today" is judged in the given zone, not UTC', () => {
    // 2026-10-25T02:00Z is still Oct 24 in Chicago, so Oct 25 is the future there.
    const lateEvening = new Date('2026-10-25T02:00:00.000Z');
    expect(startInstantFor('2026-10-25', lateEvening, CHICAGO)).toEqual({ ok: false, reason: 'future' });
    expect(startInstantFor('2026-10-24', lateEvening, CHICAGO)).toEqual({
      ok: true,
      instant: '2026-10-25T02:00:00.000Z',
    });
  });

  it('rejects an invalid date string', () => {
    expect(() => startInstantFor('2026-02-30', NOW, CHICAGO)).toThrow(RangeError);
  });
});

describe('editStartInstantFor (AC19 instant rule)', () => {
  it('keeps the existing instant when the date equals the current start date', () => {
    expect(editStartInstantFor('2026-10-18', '2026-10-18T19:30:00.000Z', NOW, CHICAGO)).toEqual({
      ok: true,
      instant: '2026-10-18T19:30:00.000Z',
    });
    // Same for an entry started earlier today.
    expect(editStartInstantFor('2026-10-24', '2026-10-24T12:00:00.000Z', NOW, CHICAGO)).toEqual({
      ok: true,
      instant: '2026-10-24T12:00:00.000Z',
    });
  });

  it('moves to the first instant of another past date', () => {
    expect(editStartInstantFor('2026-10-16', '2026-10-18T19:30:00.000Z', NOW, CHICAGO)).toEqual({
      ok: true,
      instant: '2026-10-16T05:00:00.000Z',
    });
  });

  it('moving to today uses now; a future date is invalid', () => {
    expect(editStartInstantFor('2026-10-24', '2026-10-18T05:00:00.000Z', NOW, CHICAGO)).toEqual({
      ok: true,
      instant: '2026-10-24T13:05:00.000Z',
    });
    expect(editStartInstantFor('2026-10-26', '2026-10-18T05:00:00.000Z', NOW, CHICAGO)).toEqual({
      ok: false,
      reason: 'future',
    });
  });

  it('compares the current start date in the given zone', () => {
    // 2026-10-19T03:00Z is Oct 18 22:00 in Chicago.
    expect(editStartInstantFor('2026-10-18', '2026-10-19T03:00:00.000Z', NOW, CHICAGO)).toEqual({
      ok: true,
      instant: '2026-10-19T03:00:00.000Z',
    });
  });
});
