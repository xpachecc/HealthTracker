// Spec 007 T31 (AC32): merged stage timeline rebuild — overlap, two open entries, exact duplicates — and the
// "N entries adjusted" count reported by planMerge.
import { describe, expect, it } from 'vitest';
import minimal from '../../test/fixtures/export/v1-minimal.json';
import { buildDietStageEntry } from '../../test/factories';
import { applyPlan, planMerge } from '../merge/plan';
import { ExportEnvelopeV1Schema } from '../schemas/export-envelope';
import { checkHistoryInvariants, rebuildTimeline } from './history-invariants';

const NOW = '2026-11-03T12:00:00.000Z';
const id = (n: number) => `6a000000-0000-4000-8000-00000000000${n}`;
const T1 = '2026-10-10T05:00:00.000Z';
const T2 = '2026-10-15T05:00:00.000Z';
const T3 = '2026-10-20T05:00:00.000Z';

const live = (rows: ReturnType<typeof rebuildTimeline>, all: ReturnType<typeof rebuildTimeline>) => {
  const byId = new Map(all.map((row) => [row.id, row]));
  for (const row of rows) byId.set(row.id, row);
  return [...byId.values()].filter((row) => row.deletedAt === undefined);
};

describe('rebuildTimeline (T31)', () => {
  it('a valid history needs no change', () => {
    const rows = [
      buildDietStageEntry({ id: id(1), stageCode: 'clear_liquid', startedAt: T1, endedAt: T2, direction: 'start' }),
      buildDietStageEntry({ id: id(2), stageCode: 'full_liquid', startedAt: T2, direction: 'advance' }),
    ];
    expect(rebuildTimeline(rows, NOW)).toEqual([]);
  });

  it('two open entries: the earlier is closed at the next start and directions are re-derived', () => {
    const rows = [
      buildDietStageEntry({ id: id(1), stageCode: 'full_liquid', startedAt: T1, direction: 'start' }),
      buildDietStageEntry({ id: id(2), stageCode: 'clear_liquid', startedAt: T2, direction: 'start' }),
    ];
    const changed = rebuildTimeline(rows, NOW);
    expect(changed).toEqual([
      { ...rows[0], endedAt: T2, updatedAt: NOW },
      { ...rows[1], direction: 'regress', updatedAt: NOW },
    ]);
    expect(checkHistoryInvariants(live(changed, rows), new Date(NOW))).toEqual([]);
  });

  it('overlapping ranges are chained; the last entry is left open', () => {
    const rows = [
      buildDietStageEntry({ id: id(1), stageCode: 'clear_liquid', startedAt: T1, endedAt: T3, direction: 'start' }),
      buildDietStageEntry({ id: id(2), stageCode: 'full_liquid', startedAt: T2, endedAt: NOW, direction: 'advance' }),
    ];
    const changed = rebuildTimeline(rows, NOW);
    const [, last] = rows;
    if (last === undefined) throw new Error('fixture row missing');
    const { endedAt: _open, ...lastWithoutEnd } = last;
    void _open;
    expect(changed).toEqual([
      { ...rows[0], endedAt: T2, updatedAt: NOW },
      { ...lastWithoutEnd, updatedAt: NOW },
    ]);
    expect(changed[1]).not.toHaveProperty('endedAt');
  });

  it('exact duplicates of (stageCode, startedAt): the later updatedAt is kept, the other soft-deleted', () => {
    const older = buildDietStageEntry({
      id: id(1),
      stageCode: 'soft',
      startedAt: T1,
      updatedAt: T1,
      direction: 'start',
    });
    const newer = buildDietStageEntry({
      id: id(2),
      stageCode: 'soft',
      startedAt: T1,
      updatedAt: T2,
      direction: 'start',
      notes: 'kept',
    });
    const changed = rebuildTimeline([newer, older], NOW);
    expect(changed).toEqual([{ ...older, deletedAt: NOW, updatedAt: NOW }]);
  });

  it('tombstones are ignored and never changed', () => {
    const tomb = buildDietStageEntry({ id: id(3), stageCode: 'npo', startedAt: T2, deletedAt: T3, direction: 'start' });
    const open = buildDietStageEntry({ id: id(1), stageCode: 'soft', startedAt: T1, direction: 'start' });
    expect(rebuildTimeline([open, tomb], NOW)).toEqual([]);
  });
});

describe('planMerge stage-history rebuild (T31)', () => {
  it('combining two open histories rebuilds the timeline and counts adjusted entries', () => {
    const env = ExportEnvelopeV1Schema.parse(structuredClone(minimal));
    env.tables.settings = [];
    env.tables.dietStageEntries = [
      buildDietStageEntry({ id: id(2), stageCode: 'full_liquid', startedAt: T2, direction: 'start' }),
    ];
    const local = {
      ...ExportEnvelopeV1Schema.parse(structuredClone(minimal)).tables,
      dietStageEntries: [
        buildDietStageEntry({ id: id(1), stageCode: 'clear_liquid', startedAt: T1, direction: 'start' }),
      ],
    };
    const plan = planMerge(env, local, NOW);
    expect(plan.stageAdjustments).toBe(2);
    expect(plan.counts.dietStageEntries).toEqual({ inserted: 1, updated: 1 });
    const merged = applyPlan(local, plan);
    expect(checkHistoryInvariants(merged.dietStageEntries, new Date(NOW))).toEqual([]);
    expect(merged.dietStageEntries.find((row) => row.id === id(2))).toMatchObject({
      direction: 'advance',
      updatedAt: NOW,
    });

    const again = planMerge(env, merged, '2026-11-04T00:00:00.000Z');
    expect(again).toMatchObject({ isNoop: true, stageAdjustments: 0 });
  });

  it('no rebuild when the merged history is valid', () => {
    const env = ExportEnvelopeV1Schema.parse(structuredClone(minimal));
    env.tables.settings = [];
    env.tables.dietStageEntries = [
      buildDietStageEntry({ id: id(1), stageCode: 'clear_liquid', startedAt: T1, endedAt: T2, direction: 'start' }),
    ];
    const local = {
      ...ExportEnvelopeV1Schema.parse(structuredClone(minimal)).tables,
      dietStageEntries: [
        buildDietStageEntry({ id: id(2), stageCode: 'full_liquid', startedAt: T2, direction: 'advance' }),
      ],
    };
    expect(planMerge(env, local, NOW).stageAdjustments).toBe(0);
  });
});
