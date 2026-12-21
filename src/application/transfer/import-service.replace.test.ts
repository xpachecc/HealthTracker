// Spec 007 ImportService.commit — Replace: T21 (AC22 user backup first; cancel aborts), T22 service part (AC23 snapshot
// before the transaction, regardless of the checkbox), T23 (AC24 timestamps kept, changes rebuilt, drafts cleared,
// deviceId/secrets untouched), T24 (AC25 injected failure → database exactly as before), T26 (AC27 round trip).
import { afterEach, describe, expect, it, vi } from 'vitest';
import golden from '../../test/fixtures/export/v1-006.json';
import { ExportEnvelopeV1Schema, USER_TABLE_NAMES } from '../../domain/schemas/export-envelope';
import { buildMeal } from '../../test/factories';
import { FixedClock } from '../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import type { FileSinkResult, SinkFile } from '../ports/file-sink';
import type { ImportPreview } from './import-service';

let test: TestServices | undefined;
let sinkResult: FileSinkResult | Error = 'downloaded';
const sink = {
  save: vi.fn<(file: SinkFile) => Promise<FileSinkResult>>(async () => {
    if (sinkResult instanceof Error) throw sinkResult;
    return sinkResult;
  }),
};

afterEach(async () => {
  vi.restoreAllMocks();
  sink.save.mockClear();
  sinkResult = 'downloaded';
  await test?.dispose();
  test = undefined;
});

const API_KEY_ROW = { key: 'anthropic_api_key', value: 'sk-ant-api03-SYNTHETIC' };
const fileOf = (content: unknown) =>
  new File([JSON.stringify(content, null, 2)], 'healthtracker-backup-2026-10-24.json', { type: 'application/json' });

/** A device with its own data (a meal, a draft, a secret) before the restore. */
async function setup() {
  test = await createTestServices({ clock: new FixedClock('2026-10-26T15:00:00.000Z'), ports: { fileSink: sink } });
  await test.db.meals.put(buildMeal({ id: '6a000000-0000-4000-8000-000000000001' }));
  await test.db.changes.add({
    entity: 'meals',
    entityId: '6a000000-0000-4000-8000-000000000001',
    op: 'put',
    at: '2026-10-25T00:00:00.000Z',
    deviceId: 'x',
  });
  await test.repos.drafts.put('meal', { notes: 'half typed' });
  await test.db.secrets.put(API_KEY_ROW);
  return test;
}

async function preview(t: TestServices, content: unknown = golden): Promise<ImportPreview> {
  const result = await t.services.import.inspect(fileOf(content), 'replace');
  if (result.kind !== 'preview') throw new Error(`expected a preview, got ${result.kind}`);
  return result;
}

async function dump(t: TestServices, tables: readonly string[]) {
  return Object.fromEntries(
    await Promise.all(tables.map(async (name) => [name, await t.db.table(name).toArray()] as const)),
  );
}
const ALL_BUT_BACKUPS = [...USER_TABLE_NAMES, 'changes', 'meta', 'drafts', 'secrets'];

describe('ImportService.commit — Replace', () => {
  it('T23: the device matches the file — timestamps kept, one put change row per row, drafts cleared, deviceId and secrets untouched', async () => {
    const t = await setup();
    const deviceId = await t.repos.meta.get('deviceId');
    const outcome = await t.services.import.commit(await preview(t), { userBackupFirst: false });

    expect(outcome).toMatchObject({
      kind: 'restored',
      mode: 'replace',
      counts: { meals: 1, symptoms: 4, checkIns: 4 },
    });
    const file = ExportEnvelopeV1Schema.parse(structuredClone(golden));
    for (const name of USER_TABLE_NAMES) {
      if (name === 'profile') continue;
      const byId = <T extends { id: string }>(rows: T[]) => [...rows].sort((a, b) => a.id.localeCompare(b.id));
      expect(byId(await t.db.table(name).toArray())).toEqual(byId(file.tables[name]));
    }
    // Spec 002 AC2 (after commit): the imported profile had no onboardingCompletedAt, so it is set once.
    const { updatedAt: _u, ...fileProfile } = file.tables.profile[0] ?? { updatedAt: '' };
    void _u;
    expect(await t.db.profile.get('patient-profile')).toMatchObject({
      ...fileProfile,
      onboardingCompletedAt: '2026-10-26T15:00:00.000Z',
    });
    const changes = await t.db.changes.toArray();
    const fileRows = USER_TABLE_NAMES.reduce((n, name) => n + file.tables[name].length, 0);
    expect(changes).toHaveLength(fileRows + 1);
    expect(changes.every((c) => c.op === 'put' && c.deviceId === deviceId && c.at === '2026-10-26T15:00:00.000Z')).toBe(
      true,
    );
    expect(await t.db.drafts.count()).toBe(0);
    expect(await t.repos.meta.get('deviceId')).toBe(deviceId);
    expect(await t.db.secrets.get('anthropic_api_key')).toEqual(API_KEY_ROW);
  });

  it('AC21: imported rows carry recomputed derived values, not the file values', async () => {
    const t = await setup();
    const file = structuredClone(golden) as unknown as { tables: { meals: Record<string, unknown>[] } };
    file.tables.meals = file.tables.meals.map((meal) => ({ ...meal, localDate: '1999-01-01', foodIds: [] }));
    await t.services.import.commit(await preview(t, file), { userBackupFirst: false });
    const [stored] = await t.db.meals.toArray();
    const original = golden.tables.meals[0];
    expect(stored).toMatchObject({ localDate: original?.localDate, foodIds: original?.foodIds });
  });

  it('T22: writes the pre_import snapshot of the current data before the transaction, also without the checkbox', async () => {
    const t = await setup();
    const before = await t.services.export.buildEnvelope();
    await t.services.import.commit(await preview(t), { userBackupFirst: false });
    const [backup] = await t.db.backups.toArray();
    expect(backup).toMatchObject({ reason: 'pre_import', label: 'healthtracker-backup-2026-10-24.json' });
    expect((backup?.payload as { tables: unknown }).tables).toEqual(before.tables);
    expect(sink.save).not.toHaveBeenCalled();
  });

  it('T21: with the checkbox, a JSON export of current data goes to the FileSink first', async () => {
    const t = await setup();
    expect((await t.services.import.commit(await preview(t), { userBackupFirst: true })).kind).toBe('restored');
    expect(sink.save).toHaveBeenCalledTimes(1);
    expect(sink.save.mock.calls[0]?.[0]).toMatchObject({ name: 'healthtracker-backup-2026-10-26.json' });
  });

  it.each([
    ['cancelled', 'cancelled' as const],
    ['failed', new Error('blocked')],
  ])('T21: a %s user backup stops the restore — "Restore cancelled. Nothing was changed."', async (_label, result) => {
    const t = await setup();
    const p = await preview(t);
    const before = await dump(t, [...ALL_BUT_BACKUPS, 'backups']);
    sinkResult = result;
    expect(await t.services.import.commit(p, { userBackupFirst: true })).toEqual({ kind: 'cancelled' });
    expect(await dump(t, [...ALL_BUT_BACKUPS, 'backups'])).toEqual(before);
  });

  it('skips the user backup on a device without user data', async () => {
    const t = await createTestServices({ ports: { fileSink: sink } });
    test = t;
    expect((await t.services.import.commit(await preview(t), { userBackupFirst: true })).kind).toBe('restored');
    expect(sink.save).not.toHaveBeenCalled();
  });

  it('B5: a snapshot that does not fit stops the restore with no_space and nothing changed', async () => {
    const t = await setup();
    const p = await preview(t);
    const before = await dump(t, ALL_BUT_BACKUPS);
    const proto = Object.getPrototypeOf(t.db.backups) as { add: (...args: unknown[]) => Promise<unknown> };
    const original = proto.add;
    vi.spyOn(proto, 'add').mockImplementation(function (this: { name: string }, ...args: unknown[]) {
      return this.name === 'backups'
        ? Promise.reject(new DOMException('full', 'QuotaExceededError'))
        : original.apply(this, args);
    });
    expect(await t.services.import.commit(p, { userBackupFirst: false })).toEqual({ kind: 'no_space' });
    vi.restoreAllMocks();
    expect(await dump(t, ALL_BUT_BACKUPS)).toEqual(before);
  });

  it('T24: a failure in the middle of the transaction leaves the database exactly as before', async () => {
    const t = await setup();
    const p = await preview(t);
    const before = await dump(t, ALL_BUT_BACKUPS);
    vi.spyOn(t.repos.reactions, 'bulkUpsert').mockRejectedValue(new Error('disk error'));
    expect(await t.services.import.commit(p, { userBackupFirst: false })).toEqual({ kind: 'failed' });
    expect(await dump(t, ALL_BUT_BACKUPS)).toEqual(before);
    expect(await t.db.backups.count()).toBe(1); // the safety copy taken before the transaction
  });

  it('T26: export → wipe → Replace → export is deep-equal (round trip is lossless)', async () => {
    const t = await createTestServices({
      clock: new FixedClock('2026-10-26T15:00:00.000Z'),
      ports: { fileSink: sink },
    });
    test = t;
    const env = ExportEnvelopeV1Schema.parse(structuredClone(golden));
    // A phone's own export: its onboarding is complete.
    env.tables.profile = env.tables.profile.map((row) => ({
      ...row,
      onboardingCompletedAt: '2026-10-20T12:00:00.000Z',
    }));
    for (const name of USER_TABLE_NAMES) await t.db.table(name).bulkPut(env.tables[name]);
    const before = await t.services.export.buildEnvelope();
    const text = JSON.stringify(before, null, 2);

    for (const name of USER_TABLE_NAMES) await t.db.table(name).clear();
    const result = await t.services.import.inspect(fileOf(JSON.parse(text)), 'replace');
    if (result.kind !== 'preview') throw new Error('expected a preview');
    expect((await t.services.import.commit(result, { userBackupFirst: false })).kind).toBe('restored');

    const after = await t.services.export.buildEnvelope();
    const sorted = (e: typeof before) =>
      Object.fromEntries(
        USER_TABLE_NAMES.map((name) => [name, [...e.tables[name]].sort((a, b) => a.id.localeCompare(b.id))]),
      );
    expect(sorted(after)).toEqual(sorted(before));
  });
});
