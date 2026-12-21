import { describe, expect, it } from 'vitest';
import { buildDietStageEntry } from '../../test/factories';
import { stageAt } from './stage-at';

// America/Chicago, CDT (UTC-5) in early October: local 00:00 = 05:00Z.
const clear = buildDietStageEntry({
  id: '0b7e1c52-1d3a-4f6e-8a10-2c4d6e8f0a01',
  stageCode: 'clear_liquid',
  startedAt: '2026-10-07T05:00:00.000Z',
  endedAt: '2026-10-09T05:00:00.000Z',
  direction: 'start',
});
const full = buildDietStageEntry({
  id: '0b7e1c52-1d3a-4f6e-8a10-2c4d6e8f0a02',
  stageCode: 'full_liquid',
  startedAt: '2026-10-09T05:00:00.000Z',
  direction: 'advance',
});

describe('stageAt (AC24)', () => {
  it('spec example: boundary instants and before the first entry', () => {
    const entries = [clear, full];
    expect(stageAt(entries, '2026-10-09T04:59:59.999Z')?.stageCode).toBe('clear_liquid'); // 10-08 23:59:59.999 local
    expect(stageAt(entries, '2026-10-09T05:00:00.000Z')?.stageCode).toBe('full_liquid'); // 10-09 00:00:00.000 local
    expect(stageAt(entries, '2026-10-07T04:59:59.999Z')).toBeUndefined();
    expect(stageAt(entries, '2026-01-01T00:00:00.000Z')).toBeUndefined();
  });

  it('includes the start instant and the open entry extends forever', () => {
    expect(stageAt([clear, full], '2026-10-07T05:00:00.000Z')?.stageCode).toBe('clear_liquid');
    expect(stageAt([clear, full], '2030-01-01T00:00:00.000Z')?.stageCode).toBe('full_liquid');
  });

  it('accepts a Date and does not depend on input order', () => {
    expect(stageAt([full, clear], new Date('2026-10-08T12:00:00.000Z'))?.id).toBe(clear.id);
  });

  it('returns undefined with no entries', () => {
    expect(stageAt([], '2026-10-08T12:00:00.000Z')).toBeUndefined();
  });

  it('ignores soft-deleted entries', () => {
    const deleted = buildDietStageEntry({
      id: '0b7e1c52-1d3a-4f6e-8a10-2c4d6e8f0a06',
      stageCode: 'regular',
      startedAt: '2026-10-08T05:00:00.000Z',
      direction: 'advance',
      deletedAt: '2026-10-08T06:00:00.000Z',
    });
    expect(stageAt([clear, full, deleted], '2026-10-08T12:00:00.000Z')?.stageCode).toBe('clear_liquid');
    expect(stageAt([deleted], '2026-10-08T12:00:00.000Z')).toBeUndefined();
  });

  it('DST night (Chicago fall-back 2026-11-01, 01:00–02:00 repeated): compared as UTC instants', () => {
    // Change at the first 01:30 (CDT, 06:30Z); the repeated 01:15 (CST, 07:15Z) is later in UTC.
    const soft = buildDietStageEntry({
      id: '0b7e1c52-1d3a-4f6e-8a10-2c4d6e8f0a03',
      stageCode: 'soft',
      startedAt: '2026-10-31T05:00:00.000Z',
      endedAt: '2026-11-01T06:30:00.000Z',
      direction: 'start',
    });
    const pureed = buildDietStageEntry({
      id: '0b7e1c52-1d3a-4f6e-8a10-2c4d6e8f0a04',
      stageCode: 'pureed',
      startedAt: '2026-11-01T06:30:00.000Z',
      direction: 'regress',
    });
    expect(stageAt([soft, pureed], '2026-11-01T06:15:00.000Z')?.stageCode).toBe('soft'); // 01:15 CDT
    expect(stageAt([soft, pureed], '2026-11-01T07:15:00.000Z')?.stageCode).toBe('pureed'); // 01:15 CST
  });

  it('binary search finds the right period in a long history', () => {
    const codes = ['npo', 'clear_liquid', 'full_liquid', 'pureed', 'soft', 'low_residue', 'regular'] as const;
    const day = 86_400_000;
    const start = Date.parse('2026-01-01T06:00:00.000Z');
    const entries = Array.from({ length: 50 }, (_, i) =>
      buildDietStageEntry({
        id: `0b7e1c52-1d3a-4f6e-8a10-${String(i).padStart(12, '0')}`,
        stageCode: codes[i % 7],
        startedAt: new Date(start + i * day).toISOString(),
        ...(i < 49 ? { endedAt: new Date(start + (i + 1) * day).toISOString() } : {}),
        direction: i === 0 ? 'start' : 'change',
      }),
    );
    for (let i = 0; i < 50; i++) {
      expect(stageAt(entries, new Date(start + i * day + 1000))?.id).toBe(entries[i]?.id);
    }
  });
});
