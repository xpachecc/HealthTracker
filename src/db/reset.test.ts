// Delete all my data (spec 007 C6, AC39–AC41; ARCH §12; final review B-1): database deleted (incl. secrets, backups,
// drafts, meta), local/session storage cleared, non-precache caches deleted; a delete still blocked by another
// connection after 3 s is 'pending' and finishes, with the cleanup, when that connection closes (T37); a fresh open
// afterwards has no rows and a new deviceId (AC41).
import Dexie from 'dexie';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildMeal } from '../test/factories';
import { FixedClock } from '../test/utils/FixedClock';
import { HealthDb } from './database';
import { openDatabase } from './open';
import { DELETE_BLOCKED_TIMEOUT_MS, deletableCacheKeys, resetAllData } from './reset';

const ids = { uuid: () => crypto.randomUUID() };

afterEach(() => {
  vi.useRealTimers();
});

const stubEnv = () => ({
  localStorage: { clear: vi.fn() },
  sessionStorage: { clear: vi.fn() },
  caches: {
    keys: vi.fn(async () => ['workbox-precache-v2-https://app.example/', 'runtime-images', 'other']),
    delete: vi.fn(async (key: string) => key.length > 0),
  },
});

describe('resetAllData', () => {
  it('deletes the database, clears local/session storage and non-precache caches', async () => {
    const name = 'test-reset';
    const db = new HealthDb(name);
    await db.open();
    await db.drafts.put({ key: 'form:x', formId: 'form:x', data: {}, updatedAt: '2026-10-24T13:05:00.000Z' });
    await db.secrets.put({ key: 'anthropic_api_key', value: 'sk-ant-SYNTHETIC' });
    const env = stubEnv();

    expect((await resetAllData(db, env)).status).toBe('deleted');

    expect(await Dexie.exists(name)).toBe(false);
    expect(db.isOpen()).toBe(false);
    expect(env.localStorage.clear).toHaveBeenCalledTimes(1);
    expect(env.sessionStorage.clear).toHaveBeenCalledTimes(1);
    expect(env.caches.delete.mock.calls.map(([key]) => key)).toEqual(['runtime-images', 'other']);
  });

  it('works when storage and caches are unavailable', async () => {
    const db = new HealthDb('test-reset-bare');
    await db.open();
    expect((await resetAllData(db, {})).status).toBe('deleted');
    expect(await Dexie.exists('test-reset-bare')).toBe(false);
  });

  it('keeps only Workbox precache caches', () => {
    expect(deletableCacheKeys(['workbox-precache-v2-x', 'workbox-precache', 'images', 'workbox-runtime'])).toEqual([
      'images',
      'workbox-runtime',
    ]);
  });

  it(`still blocked after ${DELETE_BLOCKED_TIMEOUT_MS} ms → 'pending' with nothing cleared yet (review B-1)`, async () => {
    vi.useFakeTimers();
    const db = { close: vi.fn(), delete: vi.fn(() => new Promise<void>(() => undefined)) } as unknown as Dexie;
    const env = stubEnv();
    let result: string | undefined;
    void resetAllData(db, env).then((r) => (result = r.status));

    await vi.advanceTimersByTimeAsync(DELETE_BLOCKED_TIMEOUT_MS - 1);
    expect(result).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(result).toBe('pending');
    expect(env.localStorage.clear).not.toHaveBeenCalled();
    expect(env.caches.keys).not.toHaveBeenCalled();
  });

  it('a blocked delete finishes when the other connection closes, then clears storage and caches (review B-1)', async () => {
    const name = 'test-reset-blocked';
    const db = new HealthDb(name);
    await db.open();
    const other = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name);
      request.onsuccess = () => resolve(request.result); // no versionchange handler: this "tab" never closes
      request.onerror = () => reject(request.error);
    });
    const env = stubEnv();
    const result = await resetAllData(db, env, 50);
    expect(result.status).toBe('pending');
    // (No Dexie.exists() here: it opens a connection of its own, which would hold the pending delete too.)
    expect(env.localStorage.clear).not.toHaveBeenCalled();

    other.close();
    if (result.status !== 'pending') throw new Error('expected pending');
    await result.done;
    expect(await Dexie.exists(name)).toBe(false);
    expect(env.localStorage.clear).toHaveBeenCalledTimes(1);
    expect(env.caches.delete.mock.calls.map(([key]) => key)).toEqual(['runtime-images', 'other']);
  });

  it('AC41: a fresh open after the delete has no rows and a new deviceId', async () => {
    const name = 'test-reset-reopen';
    const clock = new FixedClock();
    const first = await openDatabase({ name, locale: 'en-US', clock, ids, appVersion: '1.0.0' });
    await first.meals.put(buildMeal());
    const oldDeviceId = (await first.meta.get('deviceId'))?.value;

    expect((await resetAllData(first, {})).status).toBe('deleted');
    const second = await openDatabase({ name, locale: 'en-US', clock, ids, appVersion: '1.0.0' });
    expect(await second.meals.count()).toBe(0);
    expect(await second.profile.count()).toBe(0);
    expect(await second.secrets.count()).toBe(0);
    expect(await second.backups.count()).toBe(0);
    const newDeviceId = (await second.meta.get('deviceId'))?.value;
    expect(newDeviceId).toBeDefined();
    expect(newDeviceId).not.toBe(oldDeviceId);
    second.close();
    await Dexie.delete(name);
  });
});
