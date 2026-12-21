import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HealthDb } from '../../db/database';
import { z, ZodError } from 'zod';
import { BaseEntitySchema } from '../../domain/schemas/common';
import { FixedClock } from '../../test/utils/FixedClock';
import { EntityNotFoundError, StorageFullError } from '../types';
import { DexieRepository } from './base-repository';
import { DexieUnitOfWork } from './unit-of-work';

// Generic repository behaviour on the `meals` table with a common-fields-only row schema (the real MealSchema is
// finalised by spec 004 and tested in its own repository).
const RowSchema = BaseEntitySchema;
type Meal = z.infer<typeof RowSchema>;

const DEVICE_ID = '11111111-1111-4111-8111-111111111111';
const ID_A = '0f8fad5b-d9cb-469f-a165-70867728950e';
const ID_B = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const T0 = '2026-10-24T13:05:00.000Z';

let counter = 0;
let db: HealthDb;
let clock: FixedClock;
let repo: DexieRepository<Meal>;
let uow: DexieUnitOfWork;

beforeEach(async () => {
  db = new HealthDb(`test-base-repo-${counter++}`);
  await db.open();
  clock = new FixedClock(T0, 'America/Chicago');
  repo = new DexieRepository<Meal>({ db, clock, deviceId: DEVICE_ID }, { table: 'meals', schema: RowSchema, schemaVersion: 1 });
  uow = new DexieUnitOfWork(db);
});

afterEach(async () => {
  db.close();
  await Dexie.delete(db.name);
});

const changesFor = (id: string) => db.changes.where('[entity+entityId]').equals(['meals', id]).toArray();

describe('put (AC11)', () => {
  it('stamps metadata on insert and writes exactly one change row', async () => {
    const saved = await repo.put({ id: ID_A });

    expect(saved).toEqual({ id: ID_A, createdAt: T0, updatedAt: T0, tz: 'America/Chicago', schemaVersion: 1 });
    expect(await db.meals.get(ID_A)).toEqual(saved);
    const changes = await changesFor(ID_A);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ entity: 'meals', entityId: ID_A, op: 'put', at: T0, deviceId: DEVICE_ID });
  });

  it('keeps createdAt on update and stamps updatedAt = clock.now()', async () => {
    await repo.put({ id: ID_A });
    clock.advance(60_000);
    const updated = await repo.put({ id: ID_A });

    expect(updated.createdAt).toBe(T0);
    expect(updated.updatedAt).toBe('2026-10-24T13:06:00.000Z');
    expect(await changesFor(ID_A)).toHaveLength(2);
  });

  it("keeps the entry's own tz when given, else the stored tz, else the clock's", async () => {
    expect((await repo.put({ id: ID_A, tz: 'Europe/Berlin' })).tz).toBe('Europe/Berlin');
    clock.setTz('Asia/Tokyo');
    expect((await repo.put({ id: ID_A })).tz).toBe('Europe/Berlin');
    expect((await repo.put({ id: ID_B })).tz).toBe('Asia/Tokyo');
  });

  it('ignores caller-supplied metadata', async () => {
    const input = { id: ID_A, createdAt: '2000-01-01T00:00:00.000Z', schemaVersion: 9, deletedAt: T0 } as unknown as Meal;
    const saved = await repo.put(input);
    expect(saved).toEqual({ id: ID_A, createdAt: T0, updatedAt: T0, tz: 'America/Chicago', schemaVersion: 1 });
  });

  it('rejects an invalid entity and writes nothing', async () => {
    await expect(repo.put({ id: 'not-a-uuid' })).rejects.toThrow();
    await expect(repo.put({ id: ID_A, extra: 1 } as unknown as Meal)).rejects.toThrow();
    expect(await db.meals.count()).toBe(0);
    expect(await db.changes.count()).toBe(0);
  });

  it('maps a quota error to StorageFullError', async () => {
    const quota = Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
    // Inside a transaction Dexie uses transaction-bound Table instances, so stub the shared prototype.
    const tablePrototype = Object.getPrototypeOf(db.meals) as { put: (...args: unknown[]) => Promise<unknown> };
    const spy = vi.spyOn(tablePrototype, 'put').mockRejectedValueOnce(quota);
    await expect(repo.put({ id: ID_A })).rejects.toBeInstanceOf(StorageFullError);
    spy.mockRestore();
  });
});

describe('softDelete / restore (AC11)', () => {
  it('softDelete sets deletedAt and writes op "delete"; restore clears it and writes op "restore"', async () => {
    await repo.put({ id: ID_A });
    clock.advance(1_000);
    await repo.softDelete(ID_A);

    const deleted = await db.meals.get(ID_A);
    expect(deleted?.deletedAt).toBe('2026-10-24T13:05:01.000Z');
    expect(deleted?.updatedAt).toBe('2026-10-24T13:05:01.000Z');

    clock.advance(1_000);
    await repo.restore(ID_A);
    const restored = await db.meals.get(ID_A);
    expect(restored).not.toHaveProperty('deletedAt');
    expect(restored?.updatedAt).toBe('2026-10-24T13:05:02.000Z');
    expect((await changesFor(ID_A)).map((change) => change.op)).toEqual(['put', 'delete', 'restore']);
  });

  it('softDelete with an explicit timestamp uses it for deletedAt (owner + dependents share one value)', async () => {
    await repo.put({ id: ID_A });
    clock.advance(1_000);
    await repo.softDelete(ID_A, '2026-10-24T13:05:00.500Z');
    expect(await db.meals.get(ID_A)).toMatchObject({ deletedAt: '2026-10-24T13:05:00.500Z', updatedAt: '2026-10-24T13:05:01.000Z' });
  });

  it('never hard-deletes', async () => {
    await repo.put({ id: ID_A });
    await repo.softDelete(ID_A);
    expect(await db.meals.count()).toBe(1);
  });

  it('put on a deleted row does not undelete it', async () => {
    await repo.put({ id: ID_A });
    await repo.softDelete(ID_A);
    await repo.put({ id: ID_A });
    expect((await db.meals.get(ID_A))?.deletedAt).toBe(T0);
  });

  it('rejects unknown ids', async () => {
    await expect(repo.softDelete(ID_A)).rejects.toBeInstanceOf(EntityNotFoundError);
    await expect(repo.restore(ID_A)).rejects.toBeInstanceOf(EntityNotFoundError);
  });
});

describe('transactions (AC12)', () => {
  it('a transaction that throws after put leaves neither the entity nor its change row', async () => {
    await expect(
      uow.run(['meals', 'changes'], async () => {
        await repo.put({ id: ID_A });
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');

    expect(await db.meals.get(ID_A)).toBeUndefined();
    expect(await db.changes.count()).toBe(0);
  });

  it('a unit of work that does not list "changes" still allows repository writes (review 001 #4)', async () => {
    await uow.run(['meals'], async () => {
      await repo.put({ id: ID_A });
    });
    expect(await db.meals.count()).toBe(1);
    expect(await changesFor(ID_A)).toHaveLength(1);
  });

  it('writes inside a unit of work commit together', async () => {
    await uow.run(['meals', 'changes'], async () => {
      await repo.put({ id: ID_A });
      await repo.put({ id: ID_B });
    });
    expect(await db.meals.count()).toBe(2);
    expect(await db.changes.count()).toBe(2);
  });
});

describe('reads exclude tombstones (AC13)', () => {
  beforeEach(async () => {
    await repo.put({ id: ID_A });
    await repo.put({ id: ID_B });
    await repo.softDelete(ID_B);
  });

  it('get', async () => {
    expect(await repo.get(ID_B)).toBeUndefined();
    expect((await repo.get(ID_B, { includeDeleted: true }))?.id).toBe(ID_B);
    expect((await repo.get(ID_A))?.id).toBe(ID_A);
  });

  it('getMany', async () => {
    expect((await repo.getMany([ID_A, ID_B])).map((row) => row.id)).toEqual([ID_A]);
    expect((await repo.getMany([ID_A, ID_B], { includeDeleted: true })).map((row) => row.id)).toEqual([ID_A, ID_B]);
  });

  it('all', async () => {
    expect((await repo.all()).map((row) => row.id)).toEqual([ID_A]);
    expect((await repo.all({ includeDeleted: true })).map((row) => row.id).sort()).toEqual([ID_A, ID_B].sort());
  });
});

describe('bulkUpsert', () => {
  const imported: Meal = {
    id: ID_A,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    tz: 'Europe/Berlin',
    deletedAt: '2026-01-03T00:00:00.000Z',
    schemaVersion: 1,
  };

  it('preserves timestamps and tombstones when asked, with one change row per row', async () => {
    await repo.bulkUpsert([imported], { preserveTimestamps: true });
    expect(await db.meals.get(ID_A)).toEqual(imported);
    expect(await changesFor(ID_A)).toHaveLength(1);
  });

  it('restamps updatedAt otherwise', async () => {
    await repo.bulkUpsert([imported], { preserveTimestamps: false });
    expect(await db.meals.get(ID_A)).toEqual({ ...imported, createdAt: T0, updatedAt: T0 });
  });

  it('without preserveTimestamps, an existing local tombstone is kept even if the incoming row is live (review 001 #6)', async () => {
    // Documented current behaviour; spec 007 (merge import, LWW per ADR-0006) decides the final rule.
    await repo.put({ id: ID_A });
    await repo.softDelete(ID_A);
    clock.advance(60_000);
    const live: Meal = { id: ID_A, createdAt: imported.createdAt, updatedAt: imported.updatedAt, tz: imported.tz, schemaVersion: 1 };
    await repo.bulkUpsert([live], { preserveTimestamps: false });
    expect((await db.meals.get(ID_A))?.deletedAt).toBe(T0);
  });

  it('without preserveTimestamps, an incoming tombstone is applied', async () => {
    await repo.put({ id: ID_A });
    await repo.bulkUpsert([imported], { preserveTimestamps: false });
    expect((await db.meals.get(ID_A))?.deletedAt).toBe(imported.deletedAt);
  });

  it('writes nothing if any row is invalid', async () => {
    const bad = { ...imported, id: ID_B, extra: true } as unknown as Meal;
    await expect(repo.bulkUpsert([imported, bad], { preserveTimestamps: true })).rejects.toThrow();
    expect(await db.meals.count()).toBe(0);
    expect(await db.changes.count()).toBe(0);
  });
});

describe('older-shape rows (review 001 #5 — repository contract)', () => {
  const olderRow = { id: ID_A, createdAt: T0, updatedAt: T0, tz: 'America/Chicago', schemaVersion: 1 };

  it('a field added later with a schema .default() keeps older rows deletable and restorable', async () => {
    const NewerSchema = BaseEntitySchema.extend({ notes: z.array(z.string()).default([]) }).strict();
    type Newer = z.infer<typeof NewerSchema>;
    const newer = new DexieRepository<Newer>({ db, clock, deviceId: DEVICE_ID }, { table: 'meals', schema: NewerSchema, schemaVersion: 1 });
    await db.table('meals').add(olderRow);

    await newer.softDelete(ID_A);
    await newer.restore(ID_A);
    expect(await newer.get(ID_A)).toMatchObject({ id: ID_A, notes: [] });
  });

  it('a field added later as required WITHOUT a default or backfill blocks soft delete (why the contract requires one)', async () => {
    const NewerSchema = BaseEntitySchema.extend({ mealType: z.enum(['breakfast', 'lunch']) }).strict();
    type Newer = z.infer<typeof NewerSchema>;
    const newer = new DexieRepository<Newer>({ db, clock, deviceId: DEVICE_ID }, { table: 'meals', schema: NewerSchema, schemaVersion: 2 });
    await db.table('meals').add(olderRow);

    await expect(newer.softDelete(ID_A)).rejects.toBeInstanceOf(ZodError);
    expect(await db.meals.get(ID_A)).toEqual(olderRow);
    expect(await db.changes.count()).toBe(0);
  });
});
