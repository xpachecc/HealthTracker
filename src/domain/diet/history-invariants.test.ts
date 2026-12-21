import { describe, expect, it } from 'vitest';
import { buildDietStageEntry } from '../../test/factories';
import type { DietStageEntry } from '../schemas/diet-stage-entry';
import { applyHistoryWrites, checkHistoryInvariants, repairHistory, type HistoryWrite } from './history-invariants';

const NOW = new Date('2026-10-24T13:05:00.000Z');
const id = (n: number) => `0b7e1c52-1d3a-4f6e-8a10-${String(n).padStart(12, '0')}`;
const day = (d: number) => `2026-10-${String(d).padStart(2, '0')}T05:00:00.000Z`;

function entry(n: number, overrides: Partial<DietStageEntry>): DietStageEntry {
  return buildDietStageEntry({ id: id(n), ...overrides });
}

// A valid history: Clear [7, 9) → Full [9, 12) → Soft [12, open).
const c1 = entry(1, { stageCode: 'clear_liquid', startedAt: day(7), endedAt: day(9), direction: 'start' });
const c2 = entry(2, { stageCode: 'full_liquid', startedAt: day(9), endedAt: day(12), direction: 'advance' });
const c3 = entry(3, { stageCode: 'soft', startedAt: day(12), direction: 'advance' });
const valid = [c1, c2, c3];

const codes = (entries: readonly { stageCode: string }[]) => entries.map((e) => e.stageCode);

describe('checkHistoryInvariants (AC23)', () => {
  it('accepts an empty history and a valid one (in any order)', () => {
    expect(checkHistoryInvariants([], NOW)).toEqual([]);
    expect(checkHistoryInvariants(valid, NOW)).toEqual([]);
    expect(checkHistoryInvariants([...valid].reverse(), NOW)).toEqual([]);
  });

  it('ignores tombstones', () => {
    const tombstone = entry(9, { stageCode: 'regular', startedAt: day(20), direction: 'advance', deletedAt: day(20) });
    expect(checkHistoryInvariants([...valid, tombstone], NOW)).toEqual([]);
  });

  it('(a) flags zero or two open entries', () => {
    const noneOpen = [c1, c2, { ...c3, endedAt: day(14) }];
    expect(checkHistoryInvariants(noneOpen, NOW).map((v) => v.code)).toContain('open_count');
    const twoOpen = [c1, { ...c2, endedAt: undefined }, c3];
    const violations = checkHistoryInvariants(twoOpen, NOW);
    expect(violations).toContainEqual({ code: 'open_count', entryIds: [id(2), id(3)] });
  });

  it('(b) flags a gap and an overlap', () => {
    const gap = [c1, { ...c2, endedAt: day(11) }, c3];
    expect(checkHistoryInvariants(gap, NOW)).toEqual([{ code: 'not_contiguous', entryIds: [id(2), id(3)] }]);
    const overlap = [{ ...c1, endedAt: day(10) }, c2, c3];
    expect(checkHistoryInvariants(overlap, NOW)).toEqual([{ code: 'not_contiguous', entryIds: [id(1), id(2)] }]);
  });

  it('(c) flags endedAt ≤ startedAt', () => {
    const rows = [
      { id: id(1), startedAt: day(9), endedAt: day(9) },
      { id: id(2), startedAt: day(9) },
    ];
    expect(checkHistoryInvariants(rows, NOW).map((v) => v.code)).toContain('ended_not_after_start');
  });

  it('(d) flags two live entries with the same startedAt', () => {
    const rows = [c1, c2, { ...c3, startedAt: day(9) }];
    expect(checkHistoryInvariants(rows, NOW).map((v) => v.code)).toContain('duplicate_start');
  });

  it('(e) flags a start in the future', () => {
    const rows = [c1, c2, { ...c3, startedAt: '2026-10-24T13:05:00.001Z' }];
    expect(checkHistoryInvariants(rows, NOW).map((v) => v.code)).toContain('future_start');
    const atNow = [{ id: id(1), startedAt: NOW.toISOString() }];
    expect(checkHistoryInvariants(atNow, NOW)).toEqual([]);
  });
});

function repaired(entries: DietStageEntry[]): {
  writes: HistoryWrite[];
  result: ReturnType<typeof applyHistoryWrites>;
} {
  const writes = repairHistory(entries);
  return { writes, result: applyHistoryWrites(entries, writes) };
}

function sortByStart<T extends { startedAt: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
}

describe('repairHistory (AC29)', () => {
  it('writes nothing for a valid history', () => {
    expect(repairHistory(valid)).toEqual([]);
  });

  it('two open entries: chains endedAt, keeps codes and notes', () => {
    const rows = [
      entry(1, { stageCode: 'soft', startedAt: day(12), direction: 'start', notes: 'from clinic' }),
      entry(2, { stageCode: 'pureed', startedAt: day(14), direction: 'start', notes: 'imported' }),
    ];
    const { writes, result } = repaired(rows);
    expect(checkHistoryInvariants(result, NOW)).toEqual([]);
    expect(writes).toEqual([
      {
        op: 'put',
        entry: {
          id: id(1),
          stageCode: 'soft',
          startedAt: day(12),
          endedAt: day(14),
          direction: 'start',
          notes: 'from clinic',
          tz: 'America/Chicago',
        },
      },
      {
        op: 'put',
        entry: {
          id: id(2),
          stageCode: 'pureed',
          startedAt: day(14),
          direction: 'regress',
          notes: 'imported',
          tz: 'America/Chicago',
        },
      },
    ]);
  });

  it('duplicate startedAt: soft-deletes the older-updated one, keeps the newer', () => {
    const older = entry(1, {
      stageCode: 'soft',
      startedAt: day(12),
      direction: 'start',
      updatedAt: '2026-10-12T15:00:00.000Z',
    });
    const newer = entry(2, {
      stageCode: 'pureed',
      startedAt: day(12),
      direction: 'start',
      updatedAt: '2026-10-13T15:00:00.000Z',
    });
    const { writes, result } = repaired([newer, older]);
    expect(writes).toContainEqual({ op: 'delete', id: id(1) });
    expect(writes.filter((w) => w.op === 'delete')).toHaveLength(1);
    expect(checkHistoryInvariants(result, NOW)).toEqual([]);
    expect(codes(result)).toEqual(['pureed']);
  });

  it('overlapping ranges from a merge: yields one contiguous history', () => {
    const rows = [
      entry(1, { stageCode: 'clear_liquid', startedAt: day(7), endedAt: day(11), direction: 'start' }),
      entry(2, { stageCode: 'full_liquid', startedAt: day(9), endedAt: day(14), direction: 'advance' }),
      entry(3, { stageCode: 'soft', startedAt: day(12), endedAt: day(13), direction: 'advance', notes: 'n3' }),
      entry(4, { stageCode: 'full_liquid', startedAt: day(16), direction: 'advance' }),
      entry(5, { stageCode: 'soft', startedAt: day(18), direction: 'advance' }),
    ];
    const { result, writes } = repaired(rows);
    expect(checkHistoryInvariants(result, NOW)).toEqual([]);
    const sorted = sortByStart(result);
    expect(sorted.map((e) => [e.stageCode, e.startedAt, e.endedAt, e.direction])).toEqual([
      ['clear_liquid', day(7), day(9), 'start'],
      ['full_liquid', day(9), day(12), 'advance'],
      ['soft', day(12), day(16), 'advance'],
      ['full_liquid', day(16), day(18), 'regress'],
      ['soft', day(18), undefined, 'advance'],
    ]);
    // Codes and notes untouched for every rewritten row.
    for (const write of writes) {
      if (write.op !== 'put') continue;
      const original = rows.find((r) => r.id === write.entry.id);
      expect(write.entry.stageCode).toBe(original?.stageCode);
      expect(write.entry.notes).toBe(original?.notes);
      expect(write.entry.startedAt).toBe(original?.startedAt);
    }
  });

  it('recomputes a first entry that is not "start" and a same-stage neighbour as "change"', () => {
    const rows = [
      entry(1, { stageCode: 'soft', startedAt: day(12), endedAt: day(14), direction: 'advance' }),
      entry(2, { stageCode: 'soft', startedAt: day(14), direction: 'advance' }),
    ];
    const { result } = repaired(rows);
    expect(sortByStart(result).map((e) => e.direction)).toEqual(['start', 'change']);
  });

  it('ignores tombstones in the input and never writes them', () => {
    const tombstone = entry(9, { stageCode: 'regular', startedAt: day(12), direction: 'advance', deletedAt: day(12) });
    const writes = repairHistory([...valid, tombstone]);
    expect(writes).toEqual([]);
  });

  it('three entries sharing a start: keeps only the newest', () => {
    const rows = [1, 2, 3].map((n) =>
      entry(n, { stageCode: 'soft', startedAt: day(12), direction: 'start', updatedAt: `2026-10-1${n}T15:00:00.000Z` }),
    );
    const { writes, result } = repaired(rows);
    expect(writes.filter((w) => w.op === 'delete')).toEqual([
      { op: 'delete', id: id(1) },
      { op: 'delete', id: id(2) },
    ]);
    expect(result.map((e) => e.id)).toEqual([id(3)]);
  });
});
