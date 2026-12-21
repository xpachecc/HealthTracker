import { ZodError } from 'zod';
import type { BaseEntity, EntityInput, ReadOptions, SingletonRepository } from '../types';
import { DexieRepository, type EntityConfig, type RepositoryContext } from './base-repository';

/** A table holding exactly one row with a fixed id (DATA_MODEL: `"patient-profile"`, `"settings"`). */
export class DexieSingletonRepository<T extends BaseEntity> implements SingletonRepository<T> {
  protected readonly rows: DexieRepository<T>;

  constructor(
    ctx: RepositoryContext,
    config: EntityConfig<T>,
    protected readonly fixedId: string,
  ) {
    this.rows = new DexieRepository<T>(ctx, config);
  }

  /** The stored row, or `undefined` until it is created. */
  async get(): Promise<T | undefined> {
    return this.rows.get(this.fixedId);
  }

  /** Every stored row (0 or 1; tombstones only with `includeDeleted`) — the export read path (spec 007). */
  async all(opts?: ReadOptions): Promise<T[]> {
    return this.rows.all(opts);
  }

  /** Import path (spec 007): writes the rows as given (validated); every row must carry the fixed id. */
  async bulkUpsert(entities: T[], opts: { preserveTimestamps: boolean }): Promise<void> {
    const wrong = entities.find((entity) => entity.id !== this.fixedId);
    if (wrong !== undefined) {
      throw new ZodError([{ code: 'custom', path: ['id'], message: `Singleton id must be "${this.fixedId}"` }]);
    }
    await this.rows.bulkUpsert(entities, opts);
  }

  /** Rejects (validation error, nothing written) unless `entity.id` is the fixed id. */
  async put(entity: EntityInput<T>): Promise<T> {
    if (entity.id !== this.fixedId) {
      throw new ZodError([{ code: 'custom', path: ['id'], message: `Singleton id must be "${this.fixedId}"` }]);
    }
    return this.rows.put(entity);
  }
}
