// Spec 007 ExportService.exportJson: T2 (envelope shape, all tables, tombstones), T3 (privacy: no secrets or infra
// tables), T4 (lastExportAt on success only), T6 service part (file failure → typed error, nothing changed).
import { afterEach, describe, expect, it, vi } from 'vitest';
import golden from '../../test/fixtures/export/v1-006.json';
import { ExportEnvelopeV1Schema, USER_TABLE_NAMES } from '../../domain/schemas/export-envelope';
import { FixedClock } from '../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import type { FileSink, FileSinkResult, SinkFile } from '../ports/file-sink';
import { envelopeJsonParts } from './envelope-builder';
import { ExportFailedError } from './export-service';

const API_KEY = 'sk-ant-api03-SYNTHETICTESTKEY-9fQz';
let test: TestServices | undefined;

function must<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('missing test value');
  return value;
}

afterEach(async () => {
  await test?.dispose();
  test = undefined;
});

function stubSink(result: FileSinkResult | Error = 'downloaded') {
  const saved: SinkFile[] = [];
  const sink: FileSink = {
    save: vi.fn(async (file: SinkFile) => {
      saved.push(file);
      if (result instanceof Error) throw result;
      return result;
    }),
  };
  return { sink, saved };
}

async function setup(result: FileSinkResult | Error = 'downloaded') {
  const { sink, saved } = stubSink(result);
  // 23:30 in Chicago on Oct 24 = Oct 25 UTC: the file name uses the local date.
  test = await createTestServices({ clock: new FixedClock('2026-10-25T04:30:00.000Z'), ports: { fileSink: sink } });
  const env = ExportEnvelopeV1Schema.parse(structuredClone(golden));
  const tomb = {
    ...must(env.tables.foods[0]),
    id: '0f000000-0000-4000-8000-0000000000c1',
    deletedAt: '2026-10-24T20:00:00.000Z',
  };
  env.tables.foods.push(tomb);
  for (const name of USER_TABLE_NAMES) await test.db.table(name).bulkPut(env.tables[name]);
  await test.db.secrets.put({ key: 'anthropic_api_key', value: API_KEY });
  await test.db.drafts.put({
    key: 'meal-new',
    formId: 'meal',
    data: { notes: 'draft-only text' },
    updatedAt: '2026-10-24T20:00:00.000Z',
  });
  return { sink, saved, env, tomb, test };
}

describe('ExportService.exportJson', () => {
  it('T2: hands a 2-space-indented JSON envelope of all 11 tables, tombstones included, to the sink', async () => {
    const { saved, env, tomb, test: t } = await setup();
    const result = await t.services.export.exportJson();

    expect(result).toEqual({ status: 'downloaded', fileName: 'healthtracker-backup-2026-10-24.json' });
    const [file] = saved;
    expect(file?.name).toBe('healthtracker-backup-2026-10-24.json');
    expect(file?.mime).toBe('application/json');
    const text = await must(file).blob.text();
    const parsed = JSON.parse(text) as unknown;
    const envelope = ExportEnvelopeV1Schema.parse(parsed);
    expect(text).toBe(JSON.stringify(parsed, null, 2));
    expect(envelope).toMatchObject({
      format: 'healthtracker-export',
      exportVersion: 1,
      appVersion: '0.0.0-test',
      dbVersion: 1,
      exportedAt: '2026-10-25T04:30:00.000Z',
      exportedTz: 'America/Chicago',
      includesDeleted: true,
    });
    expect(Object.keys(envelope.tables)).toEqual([...USER_TABLE_NAMES]);
    for (const name of USER_TABLE_NAMES) {
      const byId = (rows: readonly { id: string }[]) => [...rows].sort((a, b) => a.id.localeCompare(b.id));
      expect(byId(envelope.tables[name])).toEqual(byId(env.tables[name]));
    }
    expect(envelope.tables.foods).toContainEqual(tomb);
  });

  it('T3: never contains the API key, its last 4 characters, the key name, or infrastructure tables', async () => {
    const { saved, test: t } = await setup();
    await t.services.export.exportJson();
    const text = await must(saved[0]).blob.text();
    expect(text).not.toContain(API_KEY);
    expect(text).not.toContain(API_KEY.slice(-4));
    expect(text).not.toContain('anthropic_api_key');
    expect(text).not.toContain('draft-only text');
    const tables = Object.keys((JSON.parse(text) as { tables: object }).tables);
    for (const infra of ['changes', 'meta', 'drafts', 'secrets', 'backups']) expect(tables).not.toContain(infra);
    expect(text).not.toContain(String(await t.repos.meta.get('deviceId')));
  });

  it.each(['shared', 'downloaded'] as const)('T4: sets meta.lastExportAt when the sink resolves %s', async (status) => {
    const { test: t } = await setup(status);
    expect(await t.repos.meta.get('lastExportAt')).toBeUndefined();
    expect((await t.services.export.exportJson()).status).toBe(status);
    expect(await t.repos.meta.get('lastExportAt')).toBe('2026-10-25T04:30:00.000Z');
  });

  it('T4: a cancelled share sheet leaves lastExportAt unchanged and is not an error', async () => {
    const { test: t } = await setup('cancelled');
    await t.repos.meta.set('lastExportAt', '2026-10-01T00:00:00.000Z');
    expect(await t.services.export.exportJson()).toEqual({
      status: 'cancelled',
      fileName: 'healthtracker-backup-2026-10-24.json',
    });
    expect(await t.repos.meta.get('lastExportAt')).toBe('2026-10-01T00:00:00.000Z');
  });

  it('T6: a sink failure rejects with ExportFailedError and changes nothing', async () => {
    const { test: t } = await setup(new Error('disk full'));
    const before = await t.db.meals.toArray();
    await expect(t.services.export.exportJson()).rejects.toBeInstanceOf(ExportFailedError);
    expect(await t.repos.meta.get('lastExportAt')).toBeUndefined();
    expect(await t.db.meals.toArray()).toEqual(before);
  });

  it('T6: an envelope that cannot be built rejects with ExportFailedError before the sink is called', async () => {
    const { sink, test: t } = await setup();
    await t.db.meals.put({ ...must((await t.db.meals.toArray())[0]), extra: true } as never);
    await expect(t.services.export.exportJson()).rejects.toBeInstanceOf(ExportFailedError);
    expect(sink.save).not.toHaveBeenCalled();
  });
});

describe('envelopeJsonParts', () => {
  it('concatenates to JSON.stringify(envelope, null, 2), with one part per table', () => {
    const env = ExportEnvelopeV1Schema.parse(structuredClone(golden));
    const parts = envelopeJsonParts(env);
    expect(parts.join('')).toBe(JSON.stringify(env, null, 2));
    expect(parts).toHaveLength(USER_TABLE_NAMES.length + 2);
  });
});
