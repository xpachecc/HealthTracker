// Spec 007 ImportService.inspect: T13 (AC14, nothing is written before confirmation), T19 model part (AC20 counts,
// date range, flags), T33 service part (AC34, a second Combine is "Nothing new to add."), rejections from A1/A2
// (AC15, AC16, AC18) surfaced.
import { afterEach, describe, expect, it, vi } from 'vitest';
import golden from '../../test/fixtures/export/v1-006.json';
import { ExportEnvelopeV1Schema, USER_TABLE_NAMES } from '../../domain/schemas/export-envelope';
import { buildMeal } from '../../test/factories';
import { FixedClock } from '../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import { MAX_IMPORT_BYTES } from './detect';

let test: TestServices | undefined;

afterEach(async () => {
  vi.restoreAllMocks();
  await test?.dispose();
  test = undefined;
});

type Rows = Record<string, Record<string, unknown>[]>;
/** A mutable copy of the golden file. */
const goldenCopy = () => structuredClone(golden) as unknown as { tables: Rows } & Record<string, unknown>;

const fileOf = (content: unknown, name = 'healthtracker-backup-2026-10-24.json') =>
  new File([typeof content === 'string' ? content : JSON.stringify(content, null, 2)], name, {
    type: 'application/json',
  });

async function setup() {
  test = await createTestServices({ clock: new FixedClock('2026-10-25T15:00:00.000Z') });
  return test;
}

async function dump(t: TestServices) {
  const tables = [...USER_TABLE_NAMES, 'changes', 'meta', 'drafts', 'backups', 'secrets'] as const;
  return Object.fromEntries(
    await Promise.all(tables.map(async (name) => [name, await t.db.table(name).toArray()] as const)),
  );
}

describe('ImportService.inspect', () => {
  it('T13: writes nothing — no table changes, no write calls', async () => {
    const t = await setup();
    await t.db.meals.put(buildMeal({ id: '5a000000-0000-4000-8000-000000000001' }));
    await t.repos.drafts.put('meal', { notes: 'half typed' });
    const before = await dump(t);
    const proto = Object.getPrototypeOf(t.db.meals) as Record<string, unknown>;
    const spies = ['add', 'put', 'bulkAdd', 'bulkPut', 'update', 'delete', 'bulkDelete', 'clear'].map((method) =>
      vi.spyOn(proto as Record<string, (...args: unknown[]) => unknown>, method),
    );

    for (const mode of ['replace', 'merge'] as const) {
      expect((await t.services.import.inspect(fileOf(golden), mode)).kind).toBe('preview');
    }
    expect((await t.services.import.inspect(fileOf('not json'), 'replace')).kind).toBe('rejected');

    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    vi.restoreAllMocks();
    expect(await dump(t)).toEqual(before);
  });

  it('T19: preview model — file name, export date, format version, live counts, date range, flags', async () => {
    const t = await setup();
    const file = goldenCopy();
    file.tables.reactions = (file.tables.reactions ?? []).map((row, i) =>
      i === 0 ? { ...row, deletedAt: '2026-10-24T20:00:00.000Z' } : row,
    );
    const result = await t.services.import.inspect(fileOf(file), 'replace');
    if (result.kind !== 'preview') throw new Error(`expected preview, got ${JSON.stringify(result)}`);
    expect(result.model).toEqual({
      fileName: 'healthtracker-backup-2026-10-24.json',
      exportedAt: golden.exportedAt,
      exportedTz: golden.exportedTz,
      formatVersion: 1,
      mode: 'replace',
      counts: {
        meals: 1,
        symptoms: 3,
        checkIns: 4,
        stageEntries: 1,
        foods: 5,
        notesAndPrompts: 4,
        exercise: 0,
        goals: 0,
      },
      dateRange: { from: '2026-10-20', to: '2026-10-24' },
      warnings: [],
      warningCount: 0,
      stageAdjustments: 0,
      hasUserRows: false,
      hasDrafts: false,
      isNoop: false,
      fileHasProfile: true,
    });
    expect(result.plan.mode).toBe('replace');
    expect(result.envelope.tables.meals).toHaveLength(1);
  });

  it('T19: hasUserRows ignores the settings row and seed foods; hasDrafts reflects saved drafts', async () => {
    const t = await setup();
    await t.services.foodSeeds.ensureSeeds();
    let result = await t.services.import.inspect(fileOf(golden), 'replace');
    expect(result.kind === 'preview' && result.model.hasUserRows).toBe(false);
    await t.db.meals.put(buildMeal({ id: '5a000000-0000-4000-8000-000000000002' }));
    await t.repos.drafts.put('reaction', {});
    result = await t.services.import.inspect(fileOf(golden), 'replace');
    expect(result.kind === 'preview' && result.model).toMatchObject({ hasUserRows: true, hasDrafts: true });
  });

  it('surfaces dangling-reference warnings without blocking', async () => {
    const t = await setup();
    const file = goldenCopy();
    file.tables.reactions = (file.tables.reactions ?? []).map((row, i) =>
      i === 0 ? { ...row, mealIds: ['5a000000-0000-4000-8000-0000000000ff'] } : row,
    );
    const result = await t.services.import.inspect(fileOf(file), 'replace');
    expect(result.kind === 'preview' && result.model.warningCount).toBe(1);
  });

  it('T33: Combine of a file the device already holds is "Nothing new to add."', async () => {
    const t = await setup();
    const env = ExportEnvelopeV1Schema.parse(structuredClone(golden));
    for (const name of USER_TABLE_NAMES) {
      await t.db.table(name).clear();
      await t.db.table(name).bulkPut(env.tables[name]);
    }
    const result = await t.services.import.inspect(fileOf(golden), 'merge');
    expect(result.kind === 'preview' && result.model).toMatchObject({ mode: 'merge', isNoop: true, hasUserRows: true });
  });

  it('Combine reports stage adjustments when histories collide', async () => {
    const t = await setup();
    await t.db.dietStageEntries.put({
      id: '5b000000-0000-4000-8000-000000000001',
      createdAt: '2026-10-10T05:00:00.000Z',
      updatedAt: '2026-10-10T05:00:00.000Z',
      tz: 'America/Chicago',
      schemaVersion: 1,
      stageCode: 'clear_liquid',
      startedAt: '2026-10-10T05:00:00.000Z',
      direction: 'start',
    });
    const result = await t.services.import.inspect(fileOf(golden), 'merge');
    expect(result.kind === 'preview' && result.model.stageAdjustments).toBe(2);
  });

  it.each([
    ['not JSON', fileOf('{oops'), { kind: 'rejected', reason: 'invalid' }],
    ['wrong format', fileOf({ ...golden, format: 'other' }), { kind: 'rejected', reason: 'invalid' }],
    ['newer version', fileOf({ ...golden, exportVersion: 2 }), { kind: 'rejected', reason: 'newer', exportVersion: 2 }],
  ])('rejects %s (AC15/AC16)', async (_label, file, expected) => {
    const t = await setup();
    expect(await t.services.import.inspect(file, 'replace')).toEqual(expected);
  });

  it('rejects a file over 50 MB without reading it (AC15)', async () => {
    const t = await setup();
    const big = fileOf(golden);
    Object.defineProperty(big, 'size', { value: MAX_IMPORT_BYTES + 1 });
    const text = vi.spyOn(big, 'text');
    expect(await t.services.import.inspect(big, 'replace')).toEqual({ kind: 'rejected', reason: 'invalid' });
    expect(text).not.toHaveBeenCalled();
  });

  it('rejects an invalid record with its problems and count, listing no values (AC18)', async () => {
    const t = await setup();
    const file = goldenCopy();
    file.tables.meals = (file.tables.meals ?? []).map((row) => ({
      ...row,
      notes: 'x'.repeat(3000),
      extra: 'secret note',
    }));
    const result = await t.services.import.inspect(fileOf(file), 'replace');
    expect(result).toMatchObject({ kind: 'rejected', reason: 'problems', problemCount: 2 });
    expect(JSON.stringify(result)).not.toContain('secret note');
  });
});
