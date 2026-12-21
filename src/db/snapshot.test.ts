import Dexie, { type Transaction } from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import v0Fixture from '../test/fixtures/db/v0-test.json';
import v1Empty from '../test/fixtures/db/v1-empty.json';
import { FixedClock } from '../test/utils/FixedClock';
import { HealthDb, type BackupRow } from './database';
import { DatabaseUpgradeError, SnapshotFailedError } from './errors';
import { openDatabase, readDiskVersion } from './open';
import { readRecoveryEnvelope } from './recovery';
import { MAX_BACKUPS, writeSnapshot } from './snapshot';
import { stores } from './versions/v1';

interface DbFixture {
  dbVersion: number;
  stores: Record<string, string>;
  tables: Record<string, unknown[]>;
}

const ids = { uuid: () => crypto.randomUUID() };
let counter = 0;
const names: string[] = [];
const newName = () => {
  const name = `test-snapshot-${counter++}`;
  names.push(name);
  return name;
};

afterEach(async () => {
  for (const name of names.splice(0)) await Dexie.delete(name);
});

/** Creates a database on disk at the fixture's version with the fixture's rows. */
async function loadFixture(name: string, fixture: DbFixture): Promise<void> {
  const db = new Dexie(name);
  db.version(fixture.dbVersion).stores(fixture.stores);
  await db.open();
  await db.transaction('rw', db.tables, async () => {
    for (const [table, rows] of Object.entries(fixture.tables)) await db.table(table).bulkAdd(rows);
  });
  db.close();
}

/** Test-only version chain: fake v0 (Dexie 0.5) → real v1 with the given upgrade function. */
const chainDb = (upgrade: (tx: Transaction) => Promise<void>) => (name: string) => {
  const db = new HealthDb(name);
  db.version(v0Fixture.dbVersion).stores(v0Fixture.stores);
  db.version(1).upgrade(upgrade);
  return db;
};

const userRowsOf = (fixture: DbFixture) => ({
  settings: fixture.tables.settings,
  meals: fixture.tables.meals,
});

describe('writeSnapshot', () => {
  it('copies the user tables (incl. tombstones) into backups, never infrastructure tables', async () => {
    const name = newName();
    await loadFixture(name, v0Fixture);
    const clock = new FixedClock('2026-10-24T13:05:00.000Z', 'America/Chicago');

    const backup = await writeSnapshot({ name, reason: 'pre_migration', clock, ids, appVersion: '0.0.0' });

    expect(backup).toMatchObject({ reason: 'pre_migration', fromDbVersion: 0.5, createdAt: '2026-10-24T13:05:00.000Z' });
    const payload = backup.payload as { tables: Record<string, unknown[]>; dbVersion: number };
    expect(payload.dbVersion).toBe(0.5);
    expect(payload.tables).toMatchObject(userRowsOf(v0Fixture));
    expect(payload.tables.meals).toHaveLength(2);
    for (const infra of ['drafts', 'changes', 'meta', 'secrets', 'backups']) expect(payload.tables).not.toHaveProperty(infra);
  });

  it(`keeps at most ${MAX_BACKUPS} backups (the newest) after 3 runs`, async () => {
    const name = newName();
    await loadFixture(name, v0Fixture);
    const clock = new FixedClock('2026-10-24T13:05:00.000Z');
    const written: BackupRow[] = [];
    for (let run = 0; run < 3; run++) {
      written.push(await writeSnapshot({ name, reason: 'pre_migration', clock, ids, appVersion: '0.0.0' }));
      clock.advance(60_000);
    }

    const raw = new Dexie(name);
    await raw.open();
    const kept = await raw.table<BackupRow>('backups').toArray();
    raw.close();
    expect(kept.map((row) => row.id).sort()).toEqual([written[1]?.id, written[2]?.id].sort());
  });
});

describe('openDatabase with an older database on disk (AC15)', () => {
  it('writes the pre-migration snapshot before the upgrade runs, then logs the migration', async () => {
    const name = newName();
    await loadFixture(name, v0Fixture);
    let backupsSeenDuringUpgrade = -1;

    const db = await openDatabase({
      name,
      locale: 'en-US',
      clock: new FixedClock('2026-10-24T13:05:00.000Z'),
      ids,
      appVersion: '0.0.0',
      createDb: chainDb(async (tx) => {
        backupsSeenDuringUpgrade = await tx.table('backups').count();
      }),
    });

    expect(backupsSeenDuringUpgrade).toBe(1);
    const [backup] = await db.backups.toArray();
    expect(backup).toMatchObject({ reason: 'pre_migration', fromDbVersion: 0.5 });
    expect((await db.meta.get('migrationLog'))?.value).toEqual([{ from: 0.5, to: 1, at: '2026-10-24T13:05:00.000Z', ok: true }]);
    expect(db.verno).toBe(1);
    db.close();
  });

  it('leaves the old database readable via recovery when the upgrade throws', async () => {
    const name = newName();
    await loadFixture(name, v0Fixture);

    await expect(
      openDatabase({
        name,
        locale: 'en-US',
        clock: new FixedClock('2026-10-24T13:05:00.000Z'),
        ids,
        appVersion: '0.0.0',
        createDb: chainDb(async () => {
          throw new Error('upgrade bug');
        }),
      }),
    ).rejects.toBeInstanceOf(DatabaseUpgradeError);

    expect(await readDiskVersion(name)).toBe(0.5);
    const envelope = await readRecoveryEnvelope({ name, clock: new FixedClock(), appVersion: '0.0.0' });
    expect(envelope.dbVersion).toBe(0.5);
    expect(envelope.tables).toMatchObject(userRowsOf(v0Fixture));
  });
});

describe('openDatabase when the pre-migration snapshot fails (review 001 #2)', () => {
  it('rejects with SnapshotFailedError, never runs the upgrade, and the old DB stays readable', async () => {
    const name = newName();
    await loadFixture(name, v0Fixture);
    let upgradeRan = false;

    await expect(
      openDatabase({
        name,
        locale: 'en-US',
        clock: new FixedClock(),
        ids,
        appVersion: '0.0.0',
        beforeUpgrade: async () => {
          throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
        },
        createDb: chainDb(async () => {
          upgradeRan = true;
        }),
      }),
    ).rejects.toBeInstanceOf(SnapshotFailedError);

    expect(upgradeRan).toBe(false);
    expect(await readDiskVersion(name)).toBe(0.5);
    const envelope = await readRecoveryEnvelope({ name, clock: new FixedClock(), appVersion: '0.0.0' });
    expect(envelope.tables).toMatchObject(userRowsOf(v0Fixture));
  });
});

describe('golden db fixture v1-empty.json', () => {
  it('matches the permanent v1 stores and opens without an upgrade', async () => {
    expect(v1Empty.stores).toEqual(stores);
    expect(Object.values(v1Empty.tables).every((rows) => rows.length === 0)).toBe(true);

    const name = newName();
    await loadFixture(name, v1Empty);
    const db = await openDatabase({ name, locale: 'de-DE', clock: new FixedClock(), ids, appVersion: '0.0.0' });
    expect(await db.backups.count()).toBe(0);
    expect(await db.settings.count()).toBe(1);
    db.close();
  });
});
