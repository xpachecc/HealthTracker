// Spec 007 T27/T28 (planner part, AC28/AC29) and T33 unit part (AC34: Combine of an already-merged state is a no-op).
import { describe, expect, it } from 'vitest';
import golden from '../../test/fixtures/export/v1-006.json';
import minimal from '../../test/fixtures/export/v1-minimal.json';
import { buildAlert, buildDailyHealth, buildFood, buildSettings } from '../../test/factories';
import { ExportEnvelopeV1Schema, USER_TABLE_NAMES, type ExportEnvelopeV1 } from '../schemas/export-envelope';
import { applyPlan, overlay, planMerge, planReplace } from './plan';
import type { LocalTables } from './validate';

const file = (): ExportEnvelopeV1 => ExportEnvelopeV1Schema.parse(structuredClone(golden));
const emptyLocal = (): LocalTables => ExportEnvelopeV1Schema.parse(structuredClone(minimal)).tables;
const noTables = (): LocalTables => ({ ...emptyLocal(), settings: [] });

const NOW = '2026-11-03T12:00:00.000Z';
const LATER = '2026-11-01T00:00:00.000Z';
const EARLIER = '2026-10-01T00:00:00.000Z';

describe('planReplace', () => {
  it('writes every file row, tombstones included, and counts them as inserted', () => {
    const env = file();
    env.tables.foods = env.tables.foods.map((food, index) =>
      index === 0 ? { ...food, deletedAt: '2026-10-24T20:00:00.000Z' } : food,
    );
    const plan = planReplace(env);
    expect(plan.mode).toBe('replace');
    expect(plan.writes).toEqual(env.tables);
    expect(plan.counts.foods).toEqual({ inserted: 5, updated: 0 });
    expect(plan.counts.dailyHealth).toEqual({ inserted: 4, updated: 0 });
    expect(plan.isNoop).toBe(false);
    expect(applyPlan(emptyLocal(), plan)).toEqual(env.tables);
  });
});

describe('planMerge — by id (T27)', () => {
  it('inserts every row into an empty device', () => {
    const env = file();
    const plan = planMerge(env, noTables(), NOW);
    expect(plan.writes).toEqual(env.tables);
    for (const name of USER_TABLE_NAMES)
      expect(plan.counts[name]).toEqual({ inserted: env.tables[name].length, updated: 0 });
    expect(plan.isNoop).toBe(false);
  });

  it('newer incoming rows replace local rows whole; older and tied rows keep local', () => {
    const local = noTables();
    const newerLocal = buildFood({
      id: '0a000000-0000-4000-8000-000000000001',
      updatedAt: LATER,
      name: 'Local newer',
      nameKey: 'local newer',
    });
    const olderLocal = buildFood({
      id: '0a000000-0000-4000-8000-000000000002',
      updatedAt: EARLIER,
      name: 'Local older',
      nameKey: 'local older',
      isFavorite: true,
    });
    const tiedLocal = buildFood({
      id: '0a000000-0000-4000-8000-000000000003',
      updatedAt: EARLIER,
      name: 'Local tie',
      nameKey: 'local tie',
    });
    local.foods = [newerLocal, olderLocal, tiedLocal];

    const env = ExportEnvelopeV1Schema.parse(structuredClone(minimal));
    const incomingOlder = { ...newerLocal, updatedAt: EARLIER, name: 'Incoming' };
    const incomingNewer = { ...olderLocal, updatedAt: LATER, name: 'Incoming', isFavorite: false };
    const incomingTie = { ...tiedLocal, name: 'Incoming' };
    env.tables.foods = [incomingOlder, incomingNewer, incomingTie];
    env.tables.settings = [];

    const plan = planMerge(env, local, NOW);
    expect(plan.writes.foods).toEqual([incomingNewer]);
    expect(plan.counts.foods).toEqual({ inserted: 0, updated: 1 });
  });

  it('tombstones participate: a newer incoming tombstone soft-deletes, an older one does not', () => {
    const local = noTables();
    const a = buildFood({ id: '0a000000-0000-4000-8000-000000000004', updatedAt: EARLIER });
    const b = buildFood({ id: '0a000000-0000-4000-8000-000000000005', updatedAt: LATER });
    local.foods = [a, b];
    const env = ExportEnvelopeV1Schema.parse(structuredClone(minimal));
    env.tables.settings = [];
    env.tables.foods = [
      { ...a, updatedAt: LATER, deletedAt: LATER },
      { ...b, updatedAt: EARLIER, deletedAt: EARLIER },
    ];
    const merged = applyPlan(local, planMerge(env, local, NOW));
    expect(merged.foods.find((f) => f.id === a.id)?.deletedAt).toBe(LATER);
    expect(merged.foods.find((f) => f.id === b.id)?.deletedAt).toBeUndefined();
  });

  it('singletons merge by their fixed ids with whole-row LWW', () => {
    const local = noTables();
    local.settings = [buildSettings({ updatedAt: EARLIER, reactionWindowMinutes: 240 })];
    const env = ExportEnvelopeV1Schema.parse(structuredClone(minimal));
    env.tables.settings = [buildSettings({ updatedAt: LATER, reactionWindowMinutes: 480 })];
    const plan = planMerge(env, local, NOW);
    expect(plan.counts.settings).toEqual({ inserted: 0, updated: 1 });
    expect(applyPlan(local, plan).settings).toEqual(env.tables.settings);

    env.tables.settings = [buildSettings({ updatedAt: EARLIER, reactionWindowMinutes: 720 })];
    expect(planMerge(env, local, NOW).counts.settings).toEqual({ inserted: 0, updated: 0 });
  });
});

describe('planMerge — DailyHealth natural key (T28)', () => {
  const localRow = buildDailyHealth({
    id: '0b000000-0000-4000-8000-000000000001',
    localDate: '2026-10-24',
    updatedAt: '2026-10-25T01:30:00.000Z',
    pain: 3,
  });
  const withIncoming = (row: ReturnType<typeof buildDailyHealth>) => {
    const env = ExportEnvelopeV1Schema.parse(structuredClone(minimal));
    env.tables.settings = [];
    env.tables.dailyHealth = [row];
    const local = noTables();
    local.dailyHealth = [localRow];
    return { env, local };
  };

  it('a newer incoming row for the same date is written under the local id', () => {
    const incoming = buildDailyHealth({
      id: '0b000000-0000-4000-8000-000000000002',
      localDate: '2026-10-24',
      updatedAt: '2026-10-26T00:00:00.000Z',
      pain: 6,
    });
    const { env, local } = withIncoming(incoming);
    const plan = planMerge(env, local, NOW);
    expect(plan.writes.dailyHealth).toEqual([{ ...incoming, id: localRow.id }]);
    expect(plan.counts.dailyHealth).toEqual({ inserted: 0, updated: 1 });
    const merged = applyPlan(local, plan).dailyHealth;
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({ id: localRow.id, pain: 6 });
  });

  it('an older or tied incoming row for the same date keeps local', () => {
    for (const updatedAt of ['2026-10-24T00:00:00.000Z', localRow.updatedAt]) {
      const incoming = buildDailyHealth({
        id: '0b000000-0000-4000-8000-000000000002',
        localDate: '2026-10-24',
        updatedAt,
        pain: 6,
      });
      const { env, local } = withIncoming(incoming);
      const plan = planMerge(env, local, NOW);
      expect(plan.writes.dailyHealth).toEqual([]);
      expect(plan.isNoop).toBe(true);
    }
  });

  it('a row for another date is inserted under its own id', () => {
    const incoming = buildDailyHealth({ id: '0b000000-0000-4000-8000-000000000003', localDate: '2026-10-23' });
    const { env, local } = withIncoming(incoming);
    expect(planMerge(env, local, NOW).writes.dailyHealth).toEqual([incoming]);
  });

  it('an incoming tombstone never takes the natural-key path', () => {
    const incoming = buildDailyHealth({
      id: '0b000000-0000-4000-8000-000000000004',
      localDate: '2026-10-24',
      updatedAt: LATER,
      deletedAt: LATER,
    });
    const { env, local } = withIncoming(incoming);
    const merged = applyPlan(local, planMerge(env, local, NOW)).dailyHealth;
    expect(merged.filter((row) => row.deletedAt === undefined)).toEqual([localRow]);
    expect(merged).toContainEqual(incoming);
  });

  it('a local tombstone for the date does not attract the incoming row', () => {
    const incoming = buildDailyHealth({ id: '0b000000-0000-4000-8000-000000000005', localDate: '2026-10-24' });
    const { env, local } = withIncoming(incoming);
    local.dailyHealth = [{ ...localRow, deletedAt: localRow.updatedAt }];
    expect(planMerge(env, local, NOW).writes.dailyHealth).toEqual([incoming]);
  });
});

describe('planMerge — alerts of a re-keyed check-in (review SF-2)', () => {
  const localRow = buildDailyHealth({
    id: '0c000000-0000-4000-8000-000000000001',
    localDate: '2026-10-23',
    updatedAt: '2026-10-24T00:00:00.000Z',
  });
  const incomingId = '0c000000-0000-4000-8000-000000000002';
  const alert = buildAlert({
    id: '0c000000-0000-4000-8000-000000000003',
    createdAt: '2026-10-23T18:00:00.000Z',
    updatedAt: '2026-10-23T18:00:00.000Z',
    kind: 'red_flag',
    source: 'static',
    message: 'Noted: fever. Consider mentioning it to your care team.',
    messageKey: 'redflag.fever',
    messageParams: {},
    relatedType: 'daily_health',
    relatedId: incomingId,
    relatedParentId: undefined,
    stageCode: undefined,
    ruleId: 'redflag.fever',
    dedupKey: 'redflag.fever:2026-10-23',
    refinementStatus: undefined,
  });
  const scenario = (incomingUpdatedAt: string) => {
    const env = ExportEnvelopeV1Schema.parse(structuredClone(minimal));
    env.tables.settings = [];
    env.tables.dailyHealth = [
      buildDailyHealth({ id: incomingId, localDate: '2026-10-23', updatedAt: incomingUpdatedAt, pain: 8 }),
    ];
    env.tables.alerts = [alert];
    const local = noTables();
    local.dailyHealth = [localRow];
    return { env, local };
  };

  it.each([
    ['the file row wins', '2026-10-25T00:00:00.000Z'],
    ['the local row wins', '2026-10-20T00:00:00.000Z'],
  ])('%s: incoming alerts pointing at the incoming check-in id follow it to the local id', (_label, updatedAt) => {
    const { env, local } = scenario(updatedAt);
    const plan = planMerge(env, local, NOW);
    expect(plan.writes.alerts).toEqual([{ ...alert, relatedId: localRow.id, updatedAt: NOW }]);
    const merged = applyPlan(local, plan);
    expect(merged.dailyHealth.map((row) => row.id)).toEqual([localRow.id]);
    expect(merged.alerts[0]?.relatedId).toBe(localRow.id);
    expect(planMerge(env, merged, '2026-11-04T00:00:00.000Z').isNoop).toBe(true);
  });
});

describe('planMerge — idempotency (T33 unit part)', () => {
  it('merging the same file into the merged state is a no-op', () => {
    const env = file();
    const local = noTables();
    local.foods = [buildFood({ id: '0a000000-0000-4000-8000-0000000000aa', name: 'Mine', nameKey: 'mine' })];
    local.dailyHealth = [
      buildDailyHealth({
        id: '0b000000-0000-4000-8000-0000000000aa',
        localDate: '2026-10-23',
        updatedAt: '2026-10-20T00:00:00.000Z',
      }),
    ];
    const first = planMerge(env, local, NOW);
    expect(first.isNoop).toBe(false);
    const merged = applyPlan(local, first);
    const second = planMerge(env, merged, NOW);
    expect(second.isNoop).toBe(true);
    for (const name of USER_TABLE_NAMES) expect(second.writes[name]).toEqual([]);
  });

  it('merging a file into the device it came from is a no-op', () => {
    const env = file();
    expect(planMerge(env, env.tables, NOW).isNoop).toBe(true);
  });
});

describe('overlay', () => {
  it('replaces rows by id and appends new ones, keeping order', () => {
    expect(
      overlay(
        [
          { id: 'a', v: 1 },
          { id: 'b', v: 1 },
        ],
        [
          { id: 'b', v: 2 },
          { id: 'c', v: 2 },
        ],
      ),
    ).toEqual([
      { id: 'a', v: 1 },
      { id: 'b', v: 2 },
      { id: 'c', v: 2 },
    ]);
  });
});
