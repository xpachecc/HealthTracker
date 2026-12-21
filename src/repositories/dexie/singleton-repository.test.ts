import Dexie from 'dexie';
import { ZodError } from 'zod';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HealthDb } from '../../db/database';
import { PATIENT_PROFILE_ID, PatientProfileSchema, type PatientProfile } from '../../domain/schemas/patient-profile';
import type { Settings } from '../../domain/schemas/settings';
import { FixedClock } from '../../test/utils/FixedClock';
import type { EntityInput } from '../types';
import { SettingsRepository } from './settings-repository';
import { DexieSingletonRepository } from './singleton-repository';

const DEVICE_ID = '11111111-1111-4111-8111-111111111111';
const T0 = '2026-10-24T13:05:00.000Z';
let counter = 0;
let db: HealthDb;
let clock: FixedClock;

beforeEach(async () => {
  db = new HealthDb(`test-singleton-${counter++}`);
  await db.open();
  clock = new FixedClock(T0, 'America/Chicago');
});

afterEach(async () => {
  db.close();
  await Dexie.delete(db.name);
});

const settingsInput = (overrides: Partial<Settings> = {}): EntityInput<Settings> => ({
  id: 'settings',
  units: { weight: 'kg', temperature: 'c', fluid: 'ml', distance: 'km' },
  theme: 'dark',
  dayCounters: { sinceSurgery: true, atHome: true },
  reactionWindowMinutes: 360,
  hiddenSymptomCodes: [],
  modules: {},
  ai: { enabled: false, sendConstraints: false },
  ...overrides,
});

describe('DexieSingletonRepository', () => {
  const profileRepo = () =>
    new DexieSingletonRepository<PatientProfile>(
      { db, clock, deviceId: DEVICE_ID },
      { table: 'profile', schema: PatientProfileSchema, schemaVersion: 1 },
      PATIENT_PROFILE_ID,
    );

  it('get() returns undefined until the row is created', async () => {
    const repo = profileRepo();
    expect(await repo.get()).toBeUndefined();
    await repo.put({ id: PATIENT_PROFILE_ID, allergies: [], intolerances: [], preferences: [], careTeam: [] });
    expect((await repo.get())?.id).toBe(PATIENT_PROFILE_ID);
    expect(await db.changes.count()).toBe(1);
  });

  it('all() lists the stored row only, tombstone with includeDeleted (spec 007 export)', async () => {
    const repo = profileRepo();
    expect(await repo.all({ includeDeleted: true })).toEqual([]);
    await repo.put({ id: PATIENT_PROFILE_ID, allergies: [], intolerances: [], preferences: [], careTeam: [] });
    expect((await repo.all()).map((row) => row.id)).toEqual([PATIENT_PROFILE_ID]);
    await db.profile.update(PATIENT_PROFILE_ID, { deletedAt: T0 });
    expect(await repo.all()).toEqual([]);
    expect(await repo.all({ includeDeleted: true })).toHaveLength(1);
  });

  it('rejects a put with another id and writes nothing', async () => {
    await expect(profileRepo().put({ id: '0f8fad5b-d9cb-469f-a165-70867728950e' } as unknown as PatientProfile)).rejects.toBeInstanceOf(
      ZodError,
    );
    expect(await db.profile.count()).toBe(0);
    expect(await db.changes.count()).toBe(0);
  });
});

describe('SettingsRepository (AC14)', () => {
  it('returns locale defaults without writing when no row exists', async () => {
    const repo = new SettingsRepository({ db, clock, deviceId: DEVICE_ID }, 'en-US');
    expect(await repo.get()).toEqual({
      id: 'settings',
      createdAt: T0,
      updatedAt: T0,
      tz: 'America/Chicago',
      schemaVersion: 1,
      units: { weight: 'lb', temperature: 'f', fluid: 'fl_oz', distance: 'mi' },
      theme: 'system',
      dayCounters: { sinceSurgery: true, atHome: true },
      reactionWindowMinutes: 360,
      hiddenSymptomCodes: [],
      modules: {},
      ai: { enabled: false, sendConstraints: false },
    });
    expect(await db.settings.count()).toBe(0);
  });

  it('returns the stored row once written', async () => {
    const repo = new SettingsRepository({ db, clock, deviceId: DEVICE_ID }, 'en-US');
    await repo.put(settingsInput());
    expect((await repo.get()).theme).toBe('dark');
  });

  it.each(['0f8fad5b-d9cb-469f-a165-70867728950e', 'Settings', 'patient-profile'])(
    'rejects put with id %j with a validation error and writes nothing',
    async (id) => {
      const repo = new SettingsRepository({ db, clock, deviceId: DEVICE_ID }, 'de-DE');
      await expect(repo.put({ ...settingsInput(), id } as unknown as EntityInput<Settings>)).rejects.toBeInstanceOf(ZodError);
      expect(await db.settings.count()).toBe(0);
      expect(await db.changes.count()).toBe(0);
    },
  );
});
