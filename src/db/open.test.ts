import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { FixedClock } from '../test/utils/FixedClock';
import type { HealthDb } from './database';
import { StorageUnavailableError } from './errors';
import { openDatabase } from './open';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const T0 = '2026-10-24T13:05:00.000Z';
const ids = { uuid: () => crypto.randomUUID() };
let counter = 0;
const names: string[] = [];
const opened: HealthDb[] = [];

const newName = () => {
  const name = `test-open-${counter++}`;
  names.push(name);
  return name;
};

async function open(name: string, locale = 'de-DE', clock = new FixedClock(T0, 'Europe/Berlin')): Promise<HealthDb> {
  const db = await openDatabase({ name, locale, clock, ids, appVersion: '0.0.0' });
  opened.push(db);
  return db;
}

afterEach(async () => {
  for (const db of opened.splice(0)) db.close();
  for (const name of names.splice(0)) await Dexie.delete(name);
});

const snapshot = async (db: HealthDb) => ({
  settings: await db.settings.toArray(),
  meta: await db.meta.toArray(),
  changes: await db.changes.toArray(),
});

describe('openDatabase — first open (AC10)', () => {
  it('creates the settings row and meta deviceId + dbCreatedAt', async () => {
    const db = await open(newName());

    expect(await db.settings.toArray()).toEqual([
      {
        id: 'settings',
        createdAt: T0,
        updatedAt: T0,
        tz: 'Europe/Berlin',
        schemaVersion: 1,
        units: { weight: 'kg', temperature: 'c', fluid: 'ml', distance: 'km' },
        theme: 'system',
        dayCounters: { sinceSurgery: true, atHome: true },
        reactionWindowMinutes: 360,
        hiddenSymptomCodes: [],
        modules: {},
        ai: { enabled: false, sendConstraints: false },
      },
    ]);
    const deviceId = (await db.meta.get('deviceId'))?.value;
    expect(deviceId).toMatch(UUID_V4);
    expect((await db.meta.get('dbCreatedAt'))?.value).toBe(T0);
    expect(await db.meta.get('migrationLog')).toBeUndefined();
    expect(await db.changes.toArray()).toEqual([
      { seq: 1, entity: 'settings', entityId: 'settings', op: 'put', at: T0, deviceId },
    ]);
  });

  it('changes nothing on a second open (deep-equal incl. updatedAt)', async () => {
    const name = newName();
    const first = await open(name);
    const before = await snapshot(first);
    first.close();

    const second = await open(name, 'en-US', new FixedClock('2026-12-01T08:00:00.000Z', 'America/Chicago'));
    expect(await snapshot(second)).toEqual(before);
  });
});

describe('openDatabase — locale units (AC26)', () => {
  it('en-US gets lb / °F / fl oz / mi', async () => {
    const db = await open(newName(), 'en-US');
    expect((await db.settings.get('settings'))?.units).toEqual({ weight: 'lb', temperature: 'f', fluid: 'fl_oz', distance: 'mi' });
  });

  it('de-DE gets kg / °C / ml / km', async () => {
    const db = await open(newName(), 'de-DE');
    expect((await db.settings.get('settings'))?.units).toEqual({ weight: 'kg', temperature: 'c', fluid: 'ml', distance: 'km' });
  });
});

describe('openDatabase — IndexedDB unavailable', () => {
  it('throws StorageUnavailableError when there is no IndexedDB', async () => {
    await expect(
      openDatabase({ name: newName(), locale: 'en-US', clock: new FixedClock(), ids, appVersion: '0.0.0', dependencies: { indexedDB: undefined } }),
    ).rejects.toBeInstanceOf(StorageUnavailableError);
  });

  it('throws StorageUnavailableError when the browser blocks IndexedDB', async () => {
    const blocked = {
      open: () => {
        throw new DOMException('The operation is insecure.', 'SecurityError');
      },
    } as unknown as IDBFactory;
    await expect(
      openDatabase({
        name: newName(),
        locale: 'en-US',
        clock: new FixedClock(),
        ids,
        appVersion: '0.0.0',
        dependencies: { indexedDB: blocked, IDBKeyRange: globalThis.IDBKeyRange },
      }),
    ).rejects.toBeInstanceOf(StorageUnavailableError);
  });
});
