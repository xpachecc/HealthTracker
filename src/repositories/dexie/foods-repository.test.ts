// Spec 004 T25 (repository part, AC28–AC30): recents, favorites, hidden/deleted exclusion, seed lookup.
import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HealthDb } from '../../db/database';
import type { Food } from '../../domain/schemas/food';
import { FixedClock } from '../../test/utils/FixedClock';
import type { EntityInput } from '../types';
import { DexieFoodsRepository } from './foods-repository';

const DEVICE_ID = '11111111-1111-4111-8111-111111111111';
const T0 = '2026-10-24T13:05:00.000Z';
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const minute = (n: number) => new Date(Date.parse(T0) + n * 60_000).toISOString();
let counter = 0;
let db: HealthDb;
let clock: FixedClock;
let repo: DexieFoodsRepository;

beforeEach(async () => {
  db = new HealthDb(`test-foods-${counter++}`);
  await db.open();
  clock = new FixedClock(T0, 'America/Chicago');
  repo = new DexieFoodsRepository({ db, clock, deviceId: DEVICE_ID });
});

afterEach(async () => {
  db.close();
  await Dexie.delete(db.name);
});

function food(n: number, overrides: Partial<EntityInput<Food>> = {}): EntityInput<Food> {
  return {
    id: id(n),
    name: `Food ${n}`,
    nameKey: `food ${n}`,
    tags: [],
    defaultUnit: 'cup',
    isFluidDefault: false,
    tolerance: 'not_tried',
    isFavorite: false,
    useCount: 0,
    ...overrides,
  };
}

describe('DexieFoodsRepository', () => {
  it('put stamps metadata and writes a change row', async () => {
    const saved = await repo.put(food(1));
    expect(saved).toMatchObject({ createdAt: T0, updatedAt: T0, tz: 'America/Chicago', schemaVersion: 1 });
    expect(
      await db.changes
        .where('[entity+entityId]')
        .equals(['foods', id(1)])
        .count(),
    ).toBe(1);
  });

  it('listRecent: 12 most recently used, newest first; hidden, deleted and never-used foods excluded (AC28, AC30)', async () => {
    for (let n = 1; n <= 15; n++) await repo.put(food(n, { lastUsedAt: minute(n), useCount: 1 }));
    await repo.put(food(16)); // never used
    await repo.put(food(17, { lastUsedAt: minute(100), hiddenAt: T0 }));
    await repo.put(food(18, { lastUsedAt: minute(101) }));
    await repo.softDelete(id(18));

    const recent = await repo.listRecent(12);
    expect(recent.map((f) => f.id)).toEqual([15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4].map(id));
  });

  it('listFavorites: live, non-hidden favorites only (AC29, AC30)', async () => {
    await repo.put(food(1, { isFavorite: true }));
    await repo.put(food(2, { isFavorite: true, hiddenAt: T0 }));
    await repo.put(food(3, { isFavorite: true }));
    await repo.softDelete(id(3));
    await repo.put(food(4));
    expect((await repo.listFavorites()).map((f) => f.id)).toEqual([id(1)]);
  });

  it('listAllLive excludes hidden and deleted foods', async () => {
    await repo.put(food(1));
    await repo.put(food(2, { hiddenAt: T0 }));
    await repo.put(food(3));
    await repo.softDelete(id(3));
    expect((await repo.listAllLive()).map((f) => f.id)).toEqual([id(1)]);
  });

  it('findLiveByKey matches nameKey and normalized brand, includes hidden, excludes deleted', async () => {
    await repo.put(food(1, { name: 'Chicken broth, clear', nameKey: 'chicken broth clear' }));
    await repo.put(
      food(2, { name: 'Chicken broth, clear', nameKey: 'chicken broth clear', brand: 'Swanson', hiddenAt: T0 }),
    );
    await repo.put(food(3, { name: 'Chicken broth, clear', nameKey: 'chicken broth clear', brand: 'Pacific' }));
    await repo.softDelete(id(3));

    expect((await repo.findLiveByKey('chicken broth clear', ''))?.id).toBe(id(1));
    expect((await repo.findLiveByKey('chicken broth clear', 'swanson'))?.id).toBe(id(2));
    expect(await repo.findLiveByKey('chicken broth clear', 'pacific')).toBeUndefined();
    expect(await repo.findLiveByKey('custard', '')).toBeUndefined();
  });

  it('getBySeedKey finds seed rows, including deleted ones only when asked', async () => {
    await repo.put(food(1, { seedKey: 'water' }));
    await repo.put(food(2, { seedKey: 'milk' }));
    await repo.softDelete(id(2));
    expect((await repo.getBySeedKey('water'))?.id).toBe(id(1));
    expect(await repo.getBySeedKey('milk')).toBeUndefined();
    expect((await repo.getBySeedKey('milk', { includeDeleted: true }))?.id).toBe(id(2));
    expect(await repo.getBySeedKey('nope', { includeDeleted: true })).toBeUndefined();
  });
});
