// Emergency export (ARCH §11.3): opens the database raw — no declared version, so it works whatever version is on
// disk, including after a failed upgrade — and returns the user tables as an export envelope. Never writes or deletes.
import Dexie from 'dexie';
import { USER_TABLE_NAMES } from '../domain/schemas/export-envelope';
import { buildEnvelope, type RawExportEnvelope } from '../domain/transfer/build-envelope';
import type { DbClock, DbDependencies } from './open';
import { DB_NAME } from './versions/v1';

export interface RecoveryOptions {
  clock: DbClock;
  appVersion: string;
  name?: string;
  dependencies?: DbDependencies;
}

export async function readRecoveryEnvelope(opts: RecoveryOptions): Promise<RawExportEnvelope> {
  const raw = new Dexie(opts.name ?? DB_NAME, { ...opts.dependencies });
  try {
    await raw.open();
    const present = new Set(raw.tables.map((table) => table.name));
    const userTables = USER_TABLE_NAMES.filter((name) => present.has(name));
    const rows = await Promise.all(userTables.map(async (name) => [name, await raw.table(name).toArray()] as const));
    return buildEnvelope(Object.fromEntries(rows), {
      appVersion: opts.appVersion,
      dbVersion: raw.verno,
      exportedAt: opts.clock.now().toISOString(),
      exportedTz: opts.clock.tz(),
    });
  } finally {
    raw.close();
  }
}
