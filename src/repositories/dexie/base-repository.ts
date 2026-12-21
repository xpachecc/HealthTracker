// The only writer of entity rows (ARCH §11.2, ADR-0003): validates with the entity's Zod schema, stamps metadata,
// and appends exactly one `changes` row in the same transaction. Never hard-deletes. softDelete/restore validate the
// stored row against the current schema too — see the contract on `Repository` (later-required fields need a default
// or an upgrade backfill).
import type { Table } from 'dexie';
import type { ZodType, ZodTypeDef } from 'zod';
import type { ChangeOp, HealthDb } from '../../db/database';
import type { UserTableName } from '../../domain/schemas/export-envelope';
import {
  EntityNotFoundError,
  type BaseEntity,
  type EntityInput,
  type ReadOptions,
  type Repository,
  type RepositoryClock,
} from '../types';
import { toStorageError } from './unit-of-work';

export interface RepositoryContext {
  db: HealthDb;
  clock: RepositoryClock;
  /** `meta.deviceId`, stamped on every change row. */
  deviceId: string;
}

export interface EntityConfig<T extends BaseEntity> {
  table: UserTableName;
  schema: ZodType<T, ZodTypeDef, unknown>;
  /** Current shape version of this entity, stamped on every write. */
  schemaVersion: number;
}

export class DexieRepository<T extends BaseEntity> implements Repository<T> {
  constructor(
    protected readonly ctx: RepositoryContext,
    protected readonly config: EntityConfig<T>,
  ) {}

  protected table(): Table<T, string> {
    return this.ctx.db.table(this.config.table);
  }

  protected nowIso(): string {
    return this.ctx.clock.now().toISOString();
  }

  /** Filters out tombstones unless `includeDeleted`. */
  protected visible(rows: (T | undefined)[], opts?: ReadOptions): T[] {
    return rows.filter((row): row is T => row !== undefined && (opts?.includeDeleted === true || row.deletedAt === undefined));
  }

  /** Runs `fn` in a read-write transaction over this table and `changes` (joins an enclosing UnitOfWork). */
  protected async write<R>(fn: () => Promise<R>): Promise<R> {
    try {
      return await this.ctx.db.transaction('rw', [this.table(), this.ctx.db.changes], fn);
    } catch (error) {
      throw toStorageError(error);
    }
  }

  protected async logChange(entityId: string, op: ChangeOp, at: string): Promise<void> {
    await this.ctx.db.changes.add({ entity: this.config.table, entityId, op, at, deviceId: this.ctx.deviceId });
  }

  /** Builds the stamped row for a put: `createdAt` kept from the stored row, `deletedAt` never changed by put. */
  protected stamp(input: EntityInput<T> | T, existing: T | undefined, now: string): unknown {
    const candidate: Record<string, unknown> = { ...input };
    delete candidate.deletedAt;
    candidate.createdAt = existing?.createdAt ?? now;
    candidate.updatedAt = now;
    candidate.tz = input.tz ?? existing?.tz ?? this.ctx.clock.tz();
    candidate.schemaVersion = this.config.schemaVersion;
    if (existing?.deletedAt !== undefined) candidate.deletedAt = existing.deletedAt;
    return candidate;
  }

  async get(id: string, opts?: ReadOptions): Promise<T | undefined> {
    return this.visible([await this.table().get(id)], opts)[0];
  }

  async getMany(ids: string[], opts?: ReadOptions): Promise<T[]> {
    return this.visible(await this.table().bulkGet(ids), opts);
  }

  async all(opts?: ReadOptions): Promise<T[]> {
    return this.visible(await this.table().toArray(), opts);
  }

  async put(input: EntityInput<T>): Promise<T> {
    return this.write(async () => {
      const now = this.nowIso();
      const existing = await this.table().get(input.id);
      const entity = this.config.schema.parse(this.stamp(input, existing, now));
      await this.table().put(entity);
      await this.logChange(entity.id, 'put', now);
      return entity;
    });
  }

  async softDelete(id: string, at?: string): Promise<void> {
    await this.write(async () => {
      const existing = await this.table().get(id);
      if (!existing) throw new EntityNotFoundError(this.config.table, id);
      if (existing.deletedAt !== undefined) return;
      const now = this.nowIso();
      const entity = this.config.schema.parse({ ...existing, deletedAt: at ?? now, updatedAt: now });
      await this.table().put(entity);
      await this.logChange(id, 'delete', now);
    });
  }

  async restore(id: string): Promise<void> {
    await this.write(async () => {
      const existing = await this.table().get(id);
      if (!existing) throw new EntityNotFoundError(this.config.table, id);
      if (existing.deletedAt === undefined) return;
      const now = this.nowIso();
      const rest: Record<string, unknown> = { ...existing, updatedAt: now };
      delete rest.deletedAt;
      const entity = this.config.schema.parse(rest);
      await this.table().put(entity);
      await this.logChange(id, 'restore', now);
    });
  }

  async bulkUpsert(entities: T[], opts: { preserveTimestamps: boolean }): Promise<void> {
    await this.write(async () => {
      const now = this.nowIso();
      const existing = await this.table().bulkGet(entities.map((entity) => entity.id));
      // Validate everything before writing anything.
      const rows = entities.map((entity, index) => {
        if (opts.preserveTimestamps) return this.config.schema.parse(entity);
        const stamped = this.stamp(entity, existing[index], now) as Record<string, unknown>;
        if (entity.deletedAt !== undefined) stamped.deletedAt = entity.deletedAt;
        return this.config.schema.parse(stamped);
      });
      await this.table().bulkPut(rows);
      await this.ctx.db.changes.bulkAdd(
        rows.map((row) => ({ entity: this.config.table, entityId: row.id, op: 'put' as const, at: now, deviceId: this.ctx.deviceId })),
      );
    });
  }
}
