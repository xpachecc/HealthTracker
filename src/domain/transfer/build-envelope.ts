// Pure export-envelope assembly (ARCH §11.4). Used by the application export path and by db/snapshot.ts and
// db/recovery.ts (which may not import application/). Only the 11 user tables are ever included.
import { EXPORT_FORMAT, EXPORT_VERSION, USER_TABLE_NAMES, type UserTableName } from '../schemas/export-envelope';

export interface EnvelopeMeta {
  appVersion: string;
  dbVersion: number;
  exportedAt: string;
  exportedTz: string;
}

/** Envelope with unvalidated rows (snapshots and recovery may hold an older shape). */
export interface RawExportEnvelope extends EnvelopeMeta {
  format: typeof EXPORT_FORMAT;
  exportVersion: typeof EXPORT_VERSION;
  includesDeleted: true;
  tables: Record<UserTableName, unknown[]>;
}

/** Builds an envelope from table rows; any table that is not a user table (drafts, changes, meta…) is dropped. */
export function buildEnvelope(
  tables: Readonly<Partial<Record<string, readonly unknown[]>>>,
  meta: EnvelopeMeta,
): RawExportEnvelope {
  const userTables = Object.fromEntries(USER_TABLE_NAMES.map((name) => [name, [...(tables[name] ?? [])]])) as Record<
    UserTableName,
    unknown[]
  >;
  return {
    format: EXPORT_FORMAT,
    exportVersion: EXPORT_VERSION,
    appVersion: meta.appVersion,
    dbVersion: meta.dbVersion,
    exportedAt: meta.exportedAt,
    exportedTz: meta.exportedTz,
    includesDeleted: true,
    tables: userTables,
  };
}
