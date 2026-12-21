import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HealthDb } from '../../db/database';
import type { DietStageEntry } from '../../domain/schemas/diet-stage-entry';
import { FixedClock } from '../../test/utils/FixedClock';
import type { EntityInput } from '../types';
import { DexieDietStageEntriesRepository } from './diet-stage-entries-repository';

const DEVICE_ID = '11111111-1111-4111-8111-111111111111';
const T0 = '2026-10-24T13:05:00.000Z';
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const day = (d: number) => `2026-10-${String(d).padStart(2, '0')}T05:00:00.000Z`;
let counter = 0;
let db: HealthDb;
let clock: FixedClock;

beforeEach(async () => {
  db = new HealthDb(`test-diet-stages-${counter++}`);
  await db.open();
  clock = new FixedClock(T0, 'America/Chicago');
});

afterEach(async () => {
  db.close();
  await Dexie.delete(db.name);
});

const repo = () => new DexieDietStageEntriesRepository({ db, clock, deviceId: DEVICE_ID });

const clear: EntityInput<DietStageEntry> = { id: id(1), stageCode: 'clear_liquid', startedAt: day(7), endedAt: day(9), direction: 'start' };
const full: EntityInput<DietStageEntry> = { id: id(2), stageCode: 'full_liquid', startedAt: day(9), endedAt: day(12), direction: 'advance' };
const soft: EntityInput<DietStageEntry> = { id: id(3), stageCode: 'soft', startedAt: day(12), direction: 'advance' };

describe('DexieDietStageEntriesRepository', () => {
  it('listLive is empty and getOpen undefined with no entries', async () => {
    expect(await repo().listLive()).toEqual([]);
    expect(await repo().getOpen()).toBeUndefined();
  });

  it('listLive orders by the startedAt index regardless of insert order', async () => {
    await repo().put(soft);
    await repo().put(clear);
    await repo().put(full);
    expect((await repo().listLive()).map((e) => e.id)).toEqual([id(1), id(2), id(3)]);
  });

  it('excludes tombstones from listLive and getOpen', async () => {
    await repo().put(clear);
    await repo().put(full);
    await repo().put(soft);
    await repo().softDelete(id(2));
    expect((await repo().listLive()).map((e) => e.id)).toEqual([id(1), id(3)]);
    await repo().softDelete(id(3));
    expect(await repo().getOpen()).toBeUndefined();
    expect((await repo().all({ includeDeleted: true })).length).toBe(3);
  });

  it('getOpen returns the live entry without endedAt', async () => {
    await repo().put(clear);
    await repo().put(full);
    await repo().put(soft);
    expect(await repo().getOpen()).toMatchObject({ id: id(3), stageCode: 'soft', createdAt: T0, tz: 'America/Chicago' });
  });

  it('writes through the base repository: stamped metadata and one change row per write', async () => {
    await repo().put(soft);
    await repo().softDelete(id(3));
    await repo().restore(id(3));
    expect((await db.changes.toArray()).map((c) => [c.entity, c.entityId, c.op])).toEqual([
      ['dietStageEntries', id(3), 'put'],
      ['dietStageEntries', id(3), 'delete'],
      ['dietStageEntries', id(3), 'restore'],
    ]);
  });
});
