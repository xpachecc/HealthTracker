// Pre-migration / pre-import snapshot (ARCH §11.3, ADR-0011): opens the database WITHOUT declaring a version, copies
// every user table into an export envelope, stores it in `backups`, and keeps only the newest 2 backups.
import Dexie from 'dexie';
import { USER_TABLE_NAMES } from '../domain/schemas/export-envelope';
import { buildEnvelope } from '../domain/transfer/build-envelope';
import type { BackupReason, BackupRow } from './database';
import type { DbClock, DbDependencies, DbIds } from './open';

export const MAX_BACKUPS = 2;

export interface SnapshotOptions {
  name: string;
  reason: BackupReason;
  clock: DbClock;
  ids: DbIds;
  appVersion: string;
  label?: string;
  dependencies?: DbDependencies;
}

export async function writeSnapshot(opts: SnapshotOptions): Promise<BackupRow> {
  const raw = new Dexie(opts.name, { ...opts.dependencies });
  try {
    await raw.open();
    return await snapshotInto(raw, opts);
  } finally {
    raw.close();
  }
}

export type OpenSnapshotOptions = Omit<SnapshotOptions, 'name' | 'dependencies'>;

/**
 * The same snapshot taken through an already-open database (spec 007 B5 `pre_import`, before the import transaction).
 * One `rw` transaction over the user tables and `backups`; ring of 2 across reasons.
 */
export function writeSnapshotOpen(db: Dexie, opts: OpenSnapshotOptions): Promise<BackupRow> {
  return snapshotInto(db, opts);
}

async function snapshotInto(db: Dexie, opts: OpenSnapshotOptions): Promise<BackupRow> {
  const tableNames = new Set(db.tables.map((table) => table.name));
  if (!tableNames.has('backups')) throw new Error('Database has no backups table');
  const userTables = USER_TABLE_NAMES.filter((name) => tableNames.has(name));

  return db.transaction('rw', [...userTables, 'backups'], async () => {
    const rows = await Promise.all(userTables.map(async (name) => [name, await db.table(name).toArray()] as const));
    const now = opts.clock.now().toISOString();
    const backup: BackupRow = {
      id: opts.ids.uuid(),
      createdAt: now,
      reason: opts.reason,
      fromDbVersion: db.verno,
      ...(opts.label === undefined ? {} : { label: opts.label }),
      payload: buildEnvelope(Object.fromEntries(rows), {
        appVersion: opts.appVersion,
        dbVersion: db.verno,
        exportedAt: now,
        exportedTz: opts.clock.tz(),
      }),
    };
    const backups = db.table<BackupRow, string>('backups');
    await backups.add(backup);
    const newestFirst = await backups.orderBy('createdAt').reverse().toArray();
    await backups.bulkDelete(newestFirst.slice(MAX_BACKUPS).map((row) => row.id));
    return backup;
  });
}
