import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HealthDb } from '../db/database';
import { openDatabase } from '../db/open';
import { buildSettings } from '../test/factories';
import { FixedClock } from '../test/utils/FixedClock';
import { createAppServices } from './services';

const ids = { uuid: () => crypto.randomUUID() };
let db: HealthDb | undefined;

afterEach(async () => {
  db?.close();
  await db?.delete();
  db = undefined;
});

describe('createAppServices', () => {
  it('wires clock, ids, env, unit of work, events, module registry, repositories and services', async () => {
    const clock = new FixedClock();
    db = await openDatabase({ name: `test-app-services-${crypto.randomUUID()}`, locale: 'de-DE', clock, ids, appVersion: '1.0.0' });
    const env = { locale: 'de-DE', appVersion: '1.0.0', flags: () => false };

    const services = await createAppServices({ db, clock, ids, env });

    expect(services.clock).toBe(clock);
    expect(services.ids).toBe(ids);
    expect(services.env).toBe(env);
    expect(Object.keys(services).sort()).toEqual(['clock', 'env', 'events', 'filePicker', 'fileSink', 'ids', 'labels', 'modules', 'reconciler', 'repos', 'services', 'storagePersist', 'tabs', 'uow']);
    expect(Object.keys(services.repos).sort()).toEqual(['alerts', 'backups', 'customSymptoms', 'dailyHealth', 'dietStages', 'drafts', 'exerciseSessions', 'foods', 'goals', 'meals', 'meta', 'profile', 'reactions', 'settings']);
    expect(Object.keys(services.services).sort()).toEqual(['alerts', 'customSymptoms', 'dailyHealth', 'data', 'dietStages', 'export', 'foodSeeds', 'foods', 'import', 'meals', 'profile', 'reactions', 'settings']);
    expect(await services.repos.meta.get('deviceId')).toMatch(/^[0-9a-f-]{36}$/);
    expect(services.modules.isEnabled('core')).toBe(true);
    expect(services.modules.isEnabled('exercise')).toBe(false);
    expect((await services.services.settings.get()).units.weight).toBe('kg');
  });

  it('wires the file and label ports, preferring injected ones (spec 007 B1)', async () => {
    const clock = new FixedClock();
    db = await openDatabase({ name: `test-app-services-${crypto.randomUUID()}`, locale: 'en-US', clock, ids, appVersion: '1.0.0' });
    const env = { locale: 'en-US', appVersion: '1.0.0', flags: () => false };
    const fileSink = { save: vi.fn(async () => 'downloaded' as const) };
    const defaults = await createAppServices({ db, clock, ids, env });
    expect(typeof defaults.fileSink.save).toBe('function');
    expect(typeof defaults.filePicker.pick).toBe('function');
    expect(defaults.labels.label('mealType', 'lunch')).toBe('Lunch');
    const injected = await createAppServices({ db, clock, ids, env, ports: { fileSink } });
    expect(injected.fileSink).toBe(fileSink);
  });

  it('re-evaluates the module registry when settings change', async () => {
    const clock = new FixedClock();
    db = await openDatabase({ name: `test-app-services-${crypto.randomUUID()}`, locale: 'en-US', clock, ids, appVersion: '1.0.0' });
    const services = await createAppServices({ db, clock, ids, env: { locale: 'en-US', appVersion: '1.0.0', flags: () => false } });
    expect(services.modules.isEnabled('ostomy')).toBe(false);

    const notified = new Promise<void>((resolve) => services.modules.subscribe(resolve));
    await services.services.settings.update({ modules: { ostomy: true } });
    await notified;
    expect(services.modules.isEnabled('ostomy')).toBe(true);
  });

  it('refuses an uninitialised database', async () => {
    const clock = new FixedClock();
    db = await openDatabase({ name: `test-app-services-${crypto.randomUUID()}`, locale: 'en-US', clock, ids, appVersion: '1.0.0' });
    await db.meta.delete('deviceId');
    await expect(createAppServices({ db, clock, ids, env: { locale: 'en-US', appVersion: '1.0.0', flags: () => false } })).rejects.toThrow(
      'meta.deviceId',
    );
  });
});

describe('storage persistence wiring (AC31)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('request() calls navigator.storage.persist() once and stores the result in meta.storagePersisted', async () => {
    const persist = vi.fn(async () => true);
    vi.stubGlobal('navigator', { storage: { persist, persisted: async () => true } });
    const clock = new FixedClock();
    db = await openDatabase({ name: `test-app-services-${crypto.randomUUID()}`, locale: 'en-US', clock, ids, appVersion: '1.0.0' });
    const services = await createAppServices({ db, clock, ids, env: { locale: 'en-US', appVersion: '1.0.0', flags: () => false } });

    expect(await services.storagePersist.request()).toBe(true);
    expect(await services.storagePersist.request()).toBe(true);
    expect(persist).toHaveBeenCalledTimes(1);
    expect(await services.repos.meta.get('storagePersisted')).toBe(true);
  });
});

describe('test factories', () => {
  it('buildSettings parses through the schema', () => {
    expect(buildSettings({ theme: 'dark' }).theme).toBe('dark');
    expect(() => buildSettings({ reactionWindowMinutes: 1 })).toThrow();
  });
});
