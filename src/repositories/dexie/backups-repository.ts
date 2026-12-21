// Internal snapshots (`backups`, ADR-0011; spec 007 B5/C1). Writes go through `db/snapshot.ts` on the open database —
// one `rw` transaction over the user tables and `backups`, ring of 2 across reasons. A quota failure becomes
// `SnapshotSpaceError` so the import can stop with "Not enough space to make a safety copy…". Never exported.
import type { HealthDb } from '../../db/database';
import { writeSnapshotOpen } from '../../db/snapshot';
import {
  SnapshotSpaceError,
  StorageFullError,
  type BackupReason,
  type BackupRecord,
  type BackupsRepository,
} from '../types';
import { toStorageError } from './unit-of-work';

export interface BackupsRepositoryDeps {
  db: HealthDb;
  clock: { now(): Date; tz(): string };
  ids: { uuid(): string };
}

export class DexieBackupsRepository implements BackupsRepository {
  constructor(private readonly deps: BackupsRepositoryDeps) {}

  async write(reason: BackupReason, opts: { label?: string; appVersion: string }): Promise<BackupRecord> {
    const { db, clock, ids } = this.deps;
    try {
      return await writeSnapshotOpen(db, { reason, clock, ids, appVersion: opts.appVersion, label: opts.label });
    } catch (error) {
      const mapped = toStorageError(error);
      if (mapped instanceof StorageFullError) throw new SnapshotSpaceError({ cause: error });
      throw error;
    }
  }

  async latest(reason: BackupReason): Promise<BackupRecord | undefined> {
    const newestFirst = await this.deps.db.backups.orderBy('createdAt').reverse().toArray();
    return newestFirst.find((row) => row.reason === reason);
  }
}
