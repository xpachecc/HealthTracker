import type { HealthDb } from '../../db/database';
import { StorageFullError, type ClearingUnitOfWork, type TableName } from '../types';

function isQuotaError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const { name, inner } = error as { name?: unknown; inner?: unknown };
  return name === 'QuotaExceededError' || isQuotaError(inner);
}

/** Maps IndexedDB quota failures to `StorageFullError`; other errors pass through unchanged. */
export function toStorageError(error: unknown): unknown {
  return isQuotaError(error) ? new StorageFullError({ cause: error }) : error;
}

export class DexieUnitOfWork implements ClearingUnitOfWork {
  constructor(private readonly db: HealthDb) {}

  async run<R>(tables: readonly TableName[], fn: () => Promise<R>): Promise<R> {
    // Every repository write appends a `changes` row in the same transaction, so the scope always includes it.
    const scope = tables.includes('changes') ? tables : [...tables, 'changes' as const];
    try {
      return await this.db.transaction('rw', scope.map((name) => this.db.table(name)), fn);
    } catch (error) {
      throw toStorageError(error);
    }
  }

  async clearAll(tables: readonly TableName[]): Promise<void> {
    for (const name of tables) await this.db.table(name).clear();
  }
}
