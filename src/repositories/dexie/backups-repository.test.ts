// Spec 007 T22 (AC23, AC37): the pre-import snapshot holds the current user tables as an export envelope; the ring keeps
// the newest 2 backups across reasons (a `pre_migration` can evict a `pre_import`); a full disk → SnapshotSpaceError.
import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HealthDb } from '../../db/database';
import { buildMeal } from '../../test/factories';
import { FixedClock } from '../../test/utils/FixedClock';
import { SnapshotSpaceError } from '../types';
import { DexieBackupsRepository } from './backups-repository';

let db: HealthDb;
let clock: FixedClock;
let counter = 0;
const ids = { uuid: () => crypto.randomUUID() };

beforeEach(async () => {
  db = new HealthDb(`test-backups-${counter++}`);
  await db.open();
  clock = new FixedClock('2026-10-24T13:05:00.000Z', 'America/Chicago');
});

afterEach(async () => {
  vi.restoreAllMocks();
  db.close();
  await Dexie.delete(db.name);
});

/** Makes `add` on the `backups` table reject (Dexie hands out per-transaction Table objects, so patch the prototype). */
function failBackupsAdd(error: Error): void {
  const proto = Object.getPrototypeOf(db.backups) as { add: (...args: unknown[]) => Promise<unknown> };
  const original = proto.add;
  vi.spyOn(proto, 'add').mockImplementation(function (this: { name: string }, ...args: unknown[]) {
    return this.name === 'backups' ? Promise.reject(error) : original.apply(this, args);
  });
}

describe('DexieBackupsRepository (T22)', () => {
  it('writes a pre_import snapshot of the user tables (tombstones included) with its label', async () => {
    const live = buildMeal({ id: '4a000000-0000-4000-8000-000000000001' });
    const tomb = buildMeal({ id: '4a000000-0000-4000-8000-000000000002', deletedAt: '2026-10-24T18:00:00.000Z' });
    await db.meals.bulkPut([live, tomb]);
    await db.drafts.put({ key: 'meal-new', formId: 'meal', data: {}, updatedAt: '2026-10-24T18:00:00.000Z' });

    const backup = await new DexieBackupsRepository({ db, clock, ids }).write('pre_import', {
      label: 'healthtracker-backup-2026-10-20.json',
      appVersion: '1.0.0',
    });

    expect(backup).toMatchObject({
      reason: 'pre_import',
      createdAt: '2026-10-24T13:05:00.000Z',
      fromDbVersion: 1,
      label: 'healthtracker-backup-2026-10-20.json',
    });
    const payload = backup.payload as { format: string; tables: Record<string, unknown[]> };
    expect(payload.format).toBe('healthtracker-export');
    expect(payload.tables.meals).toEqual(expect.arrayContaining([live, tomb]));
    expect(payload.tables).not.toHaveProperty('drafts');
    expect(await db.backups.count()).toBe(1);
  });

  it('keeps the newest 2 across reasons: a later pre_migration can evict the pre_import (AC37)', async () => {
    const repo = new DexieBackupsRepository({ db, clock, ids });
    const imported = await repo.write('pre_import', { appVersion: '1.0.0' });
    expect((await repo.latest('pre_import'))?.id).toBe(imported.id);
    clock.advance(60_000);
    await repo.write('pre_migration', { appVersion: '1.0.0' });
    expect((await repo.latest('pre_import'))?.id).toBe(imported.id);
    clock.advance(60_000);
    await repo.write('pre_migration', { appVersion: '1.0.0' });
    expect(await db.backups.count()).toBe(2);
    expect(await repo.latest('pre_import')).toBeUndefined();
  });

  it('latest() returns the newest of a reason', async () => {
    const repo = new DexieBackupsRepository({ db, clock, ids });
    await repo.write('pre_import', { appVersion: '1.0.0', label: 'first' });
    clock.advance(1000);
    await repo.write('pre_import', { appVersion: '1.0.0', label: 'second' });
    expect((await repo.latest('pre_import'))?.label).toBe('second');
  });

  it('a quota failure rejects with SnapshotSpaceError and writes nothing', async () => {
    failBackupsAdd(new DOMException('full', 'QuotaExceededError'));
    await expect(
      new DexieBackupsRepository({ db, clock, ids }).write('pre_import', { appVersion: '1.0.0' }),
    ).rejects.toBeInstanceOf(SnapshotSpaceError);
    vi.restoreAllMocks();
    expect(await db.backups.count()).toBe(0);
  });

  it('other failures pass through unchanged', async () => {
    failBackupsAdd(new Error('boom'));
    await expect(
      new DexieBackupsRepository({ db, clock, ids }).write('pre_import', { appVersion: '1.0.0' }),
    ).rejects.toThrow('boom');
  });
});
