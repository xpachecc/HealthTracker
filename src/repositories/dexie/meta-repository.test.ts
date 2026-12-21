import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HealthDb } from '../../db/database';
import { MetaRepository } from './meta-repository';

let counter = 0;
let db: HealthDb;

beforeEach(async () => {
  db = new HealthDb(`test-meta-${counter++}`);
  await db.open();
});

afterEach(async () => {
  db.close();
  await Dexie.delete(db.name);
});

describe('MetaRepository', () => {
  it('round-trips typed keys', async () => {
    const meta = new MetaRepository(db);
    expect(await meta.get('deviceId')).toBeUndefined();

    await meta.set('deviceId', '11111111-1111-4111-8111-111111111111');
    await meta.set('dbCreatedAt', '2026-10-24T13:05:00.000Z');
    await meta.set('storagePersisted', false);
    await meta.set('migrationLog', [{ from: 1, to: 2, at: '2026-10-24T13:05:00.000Z', ok: true }]);

    expect(await meta.get('deviceId')).toBe('11111111-1111-4111-8111-111111111111');
    expect(await meta.get('dbCreatedAt')).toBe('2026-10-24T13:05:00.000Z');
    expect(await meta.get('storagePersisted')).toBe(false);
    expect(await meta.get('migrationLog')).toEqual([{ from: 1, to: 2, at: '2026-10-24T13:05:00.000Z', ok: true }]);
  });

  it('is not change-logged', async () => {
    await new MetaRepository(db).set('storagePersisted', true);
    expect(await db.changes.count()).toBe(0);
  });
});
