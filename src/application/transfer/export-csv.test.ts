// Spec 007 ExportService.exportCsv: T7 (zip contents, headers on empty tables, fflate unzip round trip), T4 CSV part
// (AC13: lastExportAt never changed), failures typed.
import { unzipSync } from 'fflate';
import { afterEach, describe, expect, it, vi } from 'vitest';
import golden from '../../test/fixtures/export/v1-006.json';
import { ExportEnvelopeV1Schema, USER_TABLE_NAMES } from '../../domain/schemas/export-envelope';
import { FixedClock } from '../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import type { FileSinkResult, SinkFile } from '../ports/file-sink';
import { CSV_FILE_DESCRIPTIONS } from './csv/readme';
import { CSV_FILES, ExportFailedError } from './export-service';

/** Keeps the BOM (TextDecoder drops it by default) so the test can see it. */
const utf8 = new TextDecoder('utf-8', { ignoreBOM: true });
let test: TestServices | undefined;
const saved: SinkFile[] = [];

afterEach(async () => {
  await test?.dispose();
  test = undefined;
  saved.length = 0;
});

async function setup({ result = 'downloaded', seed = true }: { result?: FileSinkResult | Error; seed?: boolean } = {}) {
  const save = vi.fn(async (file: SinkFile) => {
    saved.push(file);
    if (result instanceof Error) throw result;
    return result;
  });
  test = await createTestServices({ clock: new FixedClock('2026-10-25T04:30:00.000Z'), ports: { fileSink: { save } } });
  if (!seed) for (const name of USER_TABLE_NAMES) await test.db.table(name).clear();
  if (seed) {
    const env = ExportEnvelopeV1Schema.parse(structuredClone(golden));
    for (const name of USER_TABLE_NAMES) await test.db.table(name).bulkPut(env.tables[name]);
  }
  return test;
}

async function unzipSaved(): Promise<Record<string, string>> {
  const [file] = saved;
  if (file === undefined) throw new Error('nothing saved');
  const entries = unzipSync(new Uint8Array(await file.blob.arrayBuffer()));
  return Object.fromEntries(Object.entries(entries).map(([name, bytes]) => [name, utf8.decode(bytes)]));
}

describe('ExportService.exportCsv (T7)', () => {
  it('hands healthtracker-export-<local date>.zip (application/zip) with README.txt and one CSV per entity', async () => {
    const t = await setup();
    expect(await t.services.export.exportCsv()).toEqual({
      status: 'downloaded',
      fileName: 'healthtracker-export-2026-10-24.zip',
    });
    expect(saved[0]).toMatchObject({ name: 'healthtracker-export-2026-10-24.zip', mime: 'application/zip' });

    const files = await unzipSaved();
    expect(Object.keys(files)).toEqual(CSV_FILE_DESCRIPTIONS.map(([file]) => file));
    expect(files['README.txt']).toContain('This is a personal journal, not a medical record.');
    for (const def of CSV_FILES) {
      const content = files[def.file] ?? '';
      expect(content.startsWith('\uFEFF')).toBe(true);
      expect(content.slice(1).split('\r\n')[0]).toBe(def.columns.map((c) => c.name).join(','));
    }
    expect(files['meal_items.csv']?.split('\r\n').filter(Boolean)).toHaveLength(1 + 3);
    expect(files['reactions.csv']).toContain('Gurgling');
    expect(files['meal_items.csv']).toContain('Lunch');
  });

  it('writes a header row in every CSV when the tables are empty', async () => {
    const t = await setup({ seed: false });
    await t.services.export.exportCsv();
    const files = await unzipSaved();
    for (const def of CSV_FILES) {
      expect(files[def.file]).toBe(`\uFEFF${def.columns.map((c) => c.name).join(',')}\r\n`);
    }
  });

  it.each(['downloaded', 'shared', 'cancelled'] as const)(
    'T4/AC13: never changes meta.lastExportAt (%s)',
    async (result) => {
      const t = await setup({ result });
      await t.repos.meta.set('lastExportAt', '2026-10-01T00:00:00.000Z');
      expect((await t.services.export.exportCsv()).status).toBe(result);
      expect(await t.repos.meta.get('lastExportAt')).toBe('2026-10-01T00:00:00.000Z');
    },
  );

  it('a sink failure rejects with ExportFailedError', async () => {
    const t = await setup({ result: new Error('blocked') });
    await expect(t.services.export.exportCsv()).rejects.toBeInstanceOf(ExportFailedError);
  });
});
