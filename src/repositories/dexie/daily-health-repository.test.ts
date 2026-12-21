// Spec 006 C1 / T5: one live row per localDate, tombstone revival with the same id, queries and change rows.
import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HealthDb } from '../../db/database';
import type { DailyHealth, DailyHealthInput } from '../../domain/schemas/daily-health';
import { buildDailyHealth } from '../../test/factories/daily-health';
import { FixedClock } from '../../test/utils/FixedClock';
import type { EntityInput } from '../types';
import { DexieDailyHealthRepository } from './daily-health-repository';

const DEVICE_ID = '11111111-1111-4111-8111-111111111111';
const T0 = '2026-10-25T01:30:00.000Z';
const id = (n: number) => `50000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
let counter = 0;
let db: HealthDb;
let clock: FixedClock;
let repo: DexieDailyHealthRepository;

beforeEach(async () => {
  db = new HealthDb(`test-daily-health-${counter++}`);
  await db.open();
  clock = new FixedClock(T0, 'America/Chicago');
  repo = new DexieDailyHealthRepository({ db, clock, deviceId: DEVICE_ID });
});

afterEach(async () => {
  db.close();
  await Dexie.delete(db.name);
});

function input(n: number, extra: Partial<DailyHealthInput> = {}): EntityInput<DailyHealth> {
  const row: Record<string, unknown> = { ...buildDailyHealth({ id: id(n), ...extra }) };
  for (const key of ['createdAt', 'updatedAt', 'tz', 'schemaVersion']) delete row[key];
  return row as EntityInput<DailyHealth>;
}

describe('DexieDailyHealthRepository (spec 006 C1, T5)', () => {
  it('upsertByLocalDate inserts the first row with metadata and one change row', async () => {
    const saved = await repo.upsertByLocalDate(input(1));
    expect(saved).toMatchObject({ id: id(1), localDate: '2026-10-24', tz: 'America/Chicago', createdAt: T0 });
    expect(await repo.getByLocalDate('2026-10-24')).toEqual(saved);
    expect(await db.changes.toArray()).toMatchObject([{ entity: 'dailyHealth', entityId: id(1), op: 'put' }]);
  });

  it('a second upsert for the same date updates the live row (same id, createdAt and creation tz)', async () => {
    await repo.upsertByLocalDate(input(1));
    clock.advance(60_000);
    clock.setTz('Europe/London');
    const updated = await repo.upsertByLocalDate({ ...input(2, { pain: 7 }), tz: 'Europe/London' });
    expect(updated).toMatchObject({ id: id(1), pain: 7, createdAt: T0, tz: 'America/Chicago' });
    expect(updated.updatedAt).toBe('2026-10-25T01:31:00.000Z');
    expect(await db.dailyHealth.count()).toBe(1);
  });

  it('clear → soft delete; a later upsert revives the same id with deletedAt removed (AC5)', async () => {
    await repo.upsertByLocalDate(input(1));
    await repo.softDelete(id(1));
    expect(await repo.getByLocalDate('2026-10-24')).toBeUndefined();
    expect((await repo.getByLocalDate('2026-10-24', { includeDeleted: true }))?.deletedAt).toBeDefined();
    clock.advance(1000);
    const revived = await repo.upsertByLocalDate(input(9, { notes: 'Back again', overall: undefined }));
    expect(revived.id).toBe(id(1));
    expect(revived.deletedAt).toBeUndefined();
    expect(revived.notes).toBe('Back again');
    expect(await db.dailyHealth.count()).toBe(1);
    expect((await db.changes.toArray()).map((c) => c.op)).toEqual(['put', 'delete', 'put']);
  });

  it('revives the most recently updated tombstone when several exist', async () => {
    await db.dailyHealth.bulkPut([
      {
        ...buildDailyHealth({ id: id(1), updatedAt: '2026-10-24T10:00:00.000Z' }),
        deletedAt: '2026-10-24T10:00:00.000Z',
      },
      {
        ...buildDailyHealth({ id: id(2), updatedAt: '2026-10-24T12:00:00.000Z' }),
        deletedAt: '2026-10-24T12:00:00.000Z',
      },
    ]);
    expect((await repo.getByLocalDate('2026-10-24', { includeDeleted: true }))?.id).toBe(id(2));
    expect((await repo.upsertByLocalDate(input(3))).id).toBe(id(2));
  });

  it('one live row per date under concurrent upserts with different ids', async () => {
    const results = await Promise.all([1, 2, 3, 4, 5].map((n) => repo.upsertByLocalDate(input(n, { pain: n }))));
    expect(new Set(results.map((r) => r.id)).size).toBe(1);
    const rows = await db.dailyHealth.where('localDate').equals('2026-10-24').toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.deletedAt).toBeUndefined();
  });

  it('validates through the schema (no measure → rejected, nothing written)', async () => {
    const empty = { id: id(1), localDate: '2026-10-24' } as EntityInput<DailyHealth>;
    await expect(repo.upsertByLocalDate(empty)).rejects.toThrow();
    expect(await db.dailyHealth.count()).toBe(0);
    expect(await db.changes.count()).toBe(0);
  });

  it('listBetween: inclusive localDate range, oldest first, tombstones excluded unless asked', async () => {
    await repo.upsertByLocalDate(input(1, { localDate: '2026-10-22' }));
    await repo.upsertByLocalDate(input(2, { localDate: '2026-10-24' }));
    await repo.upsertByLocalDate(input(3, { localDate: '2026-10-23' }));
    await repo.upsertByLocalDate(input(4, { localDate: '2026-10-25' }));
    await repo.softDelete(id(3));
    const dates = async (from: string, to: string, includeDeleted = false) =>
      (await repo.listBetween(from, to, { includeDeleted })).map((r) => r.localDate);
    expect(await dates('2026-10-22', '2026-10-24')).toEqual(['2026-10-22', '2026-10-24']);
    expect(await dates('2026-10-22', '2026-10-24', true)).toEqual(['2026-10-22', '2026-10-23', '2026-10-24']);
    expect(await dates('2026-10-25', '2026-10-25')).toEqual(['2026-10-25']);
  });
});
