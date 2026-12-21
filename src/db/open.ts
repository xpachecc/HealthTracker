// DB open sequence (spec 001 §Behavior): (1) read the on-disk version without declaring one; (2) if it is older than
// the code version (and > 0), run the pre-migration hook; (3) open HealthDb (Dexie runs upgrades in one transaction);
// (4) on success record the upgrade in meta.migrationLog, on failure throw DatabaseUpgradeError (no retries, no
// deletes) — a failed snapshot throws SnapshotFailedError before any upgrade; (5) ensure the settings and meta
// initial rows in one transaction (add-if-absent, idempotent).
import Dexie, { type DexieOptions } from 'dexie';
import { SETTINGS_ID, SettingsSchema } from '../domain/schemas/settings';
import { defaultUnitsFor } from '../domain/settings/default-units';
import { HealthDb, type MetaValues, type MigrationLogEntry } from './database';
import { DatabaseUpgradeError, SnapshotFailedError, StorageUnavailableError } from './errors';
import { writeSnapshot } from './snapshot';
import { DB_NAME } from './versions/v1';

/** Structural clock / id generator (same shapes as the application ports). */
export interface DbClock {
  now(): Date;
  tz(): string;
}
export interface DbIds {
  uuid(): string;
}

export type DbDependencies = Pick<DexieOptions, 'indexedDB' | 'IDBKeyRange'>;

export interface OpenDatabaseOptions {
  /** Device locale (e.g. `navigator.language`), used for the default display units. */
  locale: string;
  clock: DbClock;
  ids: DbIds;
  /** App version recorded in the pre-migration snapshot. */
  appVersion: string;
  name?: string;
  /** IndexedDB implementation override (tests); defaults to the global one. */
  dependencies?: DbDependencies;
  /** Builds the Dexie instance; tests use it for a fake version chain. Defaults to `new HealthDb(name)`. */
  createDb?: (name: string, options?: DexieOptions) => HealthDb;
  /** Runs before an upgrade from `fromDbVersion`. Defaults to writing the pre-migration snapshot into `backups`. */
  beforeUpgrade?: (fromDbVersion: number) => Promise<void>;
}

const SETTINGS_SCHEMA_VERSION = 1;
const UNAVAILABLE_ERRORS = new Set(['MissingAPIError', 'InvalidStateError', 'SecurityError']);

function isUnavailableError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const { name, inner } = error as { name?: unknown; inner?: unknown };
  return (typeof name === 'string' && UNAVAILABLE_ERRORS.has(name)) || isUnavailableError(inner);
}

/** Version of the database on disk, or 0 if it doesn't exist. Opens without declaring a version. */
export async function readDiskVersion(name: string, dependencies?: DbDependencies): Promise<number> {
  const raw = new Dexie(name, { ...dependencies });
  try {
    await raw.open();
    return raw.verno;
  } catch (error) {
    if ((error as { name?: unknown }).name === 'NoSuchDatabaseError') return 0;
    throw error;
  } finally {
    raw.close();
  }
}

async function ensureInitialRows(db: HealthDb, opts: OpenDatabaseOptions, migration?: MigrationLogEntry): Promise<void> {
  await db.transaction('rw', [db.settings, db.meta, db.changes], async () => {
    const now = opts.clock.now().toISOString();
    const metaValue = async <K extends keyof MetaValues>(key: K) => (await db.meta.get(key))?.value as MetaValues[K] | undefined;

    let deviceId = await metaValue('deviceId');
    if (deviceId === undefined) {
      deviceId = opts.ids.uuid();
      await db.meta.add({ key: 'deviceId', value: deviceId });
    }
    if ((await metaValue('dbCreatedAt')) === undefined) {
      await db.meta.add({ key: 'dbCreatedAt', value: now });
    }
    if (migration) {
      const log = (await metaValue('migrationLog')) ?? [];
      await db.meta.put({ key: 'migrationLog', value: [...log, migration] });
    }
    if ((await db.settings.get(SETTINGS_ID)) === undefined) {
      const settings = SettingsSchema.parse({
        id: SETTINGS_ID,
        createdAt: now,
        updatedAt: now,
        tz: opts.clock.tz(),
        schemaVersion: SETTINGS_SCHEMA_VERSION,
        units: defaultUnitsFor(opts.locale),
      });
      await db.settings.add(settings);
      await db.changes.add({ entity: 'settings', entityId: SETTINGS_ID, op: 'put', at: now, deviceId });
    }
  });
}

export async function openDatabase(opts: OpenDatabaseOptions): Promise<HealthDb> {
  const name = opts.name ?? DB_NAME;
  const dependencies = opts.dependencies ?? {};
  const indexedDb = 'indexedDB' in dependencies ? dependencies.indexedDB : globalThis.indexedDB;
  if (!indexedDb) throw new StorageUnavailableError();

  let diskVersion: number;
  try {
    diskVersion = await readDiskVersion(name, dependencies);
  } catch (error) {
    if (isUnavailableError(error)) throw new StorageUnavailableError({ cause: error });
    throw error;
  }

  const db = opts.createDb ? opts.createDb(name, dependencies) : new HealthDb(name, dependencies);
  const codeVersion = db.verno;
  const upgrading = diskVersion > 0 && diskVersion < codeVersion;
  if (upgrading) {
    const beforeUpgrade =
      opts.beforeUpgrade ??
      (() =>
        writeSnapshot({ name, reason: 'pre_migration', clock: opts.clock, ids: opts.ids, appVersion: opts.appVersion, dependencies }).then(
          () => undefined,
        ));
    try {
      await beforeUpgrade(diskVersion);
    } catch (error) {
      // Never upgrade without a snapshot; the old database is untouched and can still be exported.
      throw new SnapshotFailedError(diskVersion, { cause: error });
    }
  }

  try {
    await db.open();
  } catch (error) {
    db.close();
    if (upgrading) throw new DatabaseUpgradeError(diskVersion, codeVersion, { cause: error });
    if (isUnavailableError(error)) throw new StorageUnavailableError({ cause: error });
    throw error;
  }

  const migration = upgrading
    ? { from: diskVersion, to: codeVersion, at: opts.clock.now().toISOString(), ok: true }
    : undefined;
  await ensureInitialRows(db, opts, migration);
  return db;
}
