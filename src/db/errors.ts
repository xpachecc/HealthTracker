/** IndexedDB is missing or blocked (e.g. some private-browsing modes). The app shows a full-screen message. */
export class StorageUnavailableError extends Error {
  override readonly name = 'StorageUnavailableError';
  constructor(options?: { cause?: unknown }) {
    super('IndexedDB is not available', options);
  }
}

/** A schema upgrade failed; the previous database is left intact and the recovery screen is shown. */
export class DatabaseUpgradeError extends Error {
  override readonly name = 'DatabaseUpgradeError';
  constructor(
    readonly fromDbVersion: number,
    readonly toDbVersion: number,
    options?: { cause?: unknown },
  ) {
    super(`Upgrade from database version ${fromDbVersion} to ${toDbVersion} failed`, options);
  }
}

/**
 * The pre-migration snapshot could not be written (e.g. storage full). The upgrade is not attempted — a snapshot must
 * exist before any upgrade runs — so the previous database is intact; the recovery screen offers an export.
 */
export class SnapshotFailedError extends Error {
  override readonly name = 'SnapshotFailedError';
  constructor(
    readonly fromDbVersion: number,
    options?: { cause?: unknown },
  ) {
    super(`Pre-migration snapshot of database version ${fromDbVersion} failed`, options);
  }
}
