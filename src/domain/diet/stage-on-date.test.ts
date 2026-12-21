import { describe, expect, it } from 'vitest';
import { buildDietStageEntry } from '../../test/factories';
import { endOfLocalDay, stageOnDate } from './stage-at';

const TZ = 'America/Chicago';
// Soft from Oct 18 00:00 local; moved to Pureed today (Oct 24) at 09:00 local (14:00Z); now = 13:00 local (18:00Z).
const soft = buildDietStageEntry({
  id: '0b7e1c52-1d3a-4f6e-8a10-2c4d6e8f0a01',
  stageCode: 'soft',
  startedAt: '2026-10-18T05:00:00.000Z',
  endedAt: '2026-10-24T14:00:00.000Z',
  direction: 'start',
});
const pureed = buildDietStageEntry({
  id: '0b7e1c52-1d3a-4f6e-8a10-2c4d6e8f0a02',
  stageCode: 'pureed',
  startedAt: '2026-10-24T14:00:00.000Z',
  direction: 'regress',
});
const NOW = new Date('2026-10-24T18:00:00.000Z');

describe('stageOnDate (AC17)', () => {
  it('today → the stage open now', () => {
    expect(stageOnDate([soft, pureed], '2026-10-24', TZ, NOW)?.stageCode).toBe('pureed');
  });

  it('a past day → the stage open at the end of that day', () => {
    expect(stageOnDate([soft, pureed], '2026-10-23', TZ, NOW)?.stageCode).toBe('soft');
    expect(stageOnDate([soft, pureed], '2026-10-18', TZ, NOW)?.stageCode).toBe('soft');
  });

  it('today uses now, not the end of the day', () => {
    // With the clock before the 09:00 change, the day label shows the stage open now (Soft).
    expect(stageOnDate([soft, pureed], '2026-10-24', TZ, new Date('2026-10-24T13:00:00.000Z'))?.stageCode).toBe('soft');
  });

  it('a day before the first entry → undefined; deleted entries ignored', () => {
    expect(stageOnDate([soft, pureed], '2026-10-17', TZ, NOW)).toBeUndefined();
    const deleted = { ...pureed, deletedAt: '2026-10-24T14:05:00.000Z' };
    const reopened = { ...soft, endedAt: undefined };
    expect(stageOnDate([reopened, deleted], '2026-10-24', TZ, NOW)?.stageCode).toBe('soft');
  });

  it('a first entry started mid-day counts for that day', () => {
    const first = buildDietStageEntry({ startedAt: '2026-10-20T17:00:00.000Z' });
    expect(stageOnDate([first], '2026-10-20', TZ, NOW)?.stageCode).toBe('soft');
  });
});

describe('endOfLocalDay', () => {
  it('is 23:59:59.999 local, including a 25-hour DST day', () => {
    expect(endOfLocalDay('2026-10-23', TZ).toISOString()).toBe('2026-10-24T04:59:59.999Z');
    // Fall-back day 2026-11-01 ends at 23:59:59.999 CST (UTC-6).
    expect(endOfLocalDay('2026-11-01', TZ).toISOString()).toBe('2026-11-02T05:59:59.999Z');
  });
});
