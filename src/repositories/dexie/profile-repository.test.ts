import Dexie from 'dexie';
import { ZodError } from 'zod';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HealthDb } from '../../db/database';
import type { PatientProfile } from '../../domain/schemas/patient-profile';
import { FixedClock } from '../../test/utils/FixedClock';
import { MetaRepository } from './meta-repository';
import { DexieProfileRepository } from './profile-repository';

const DEVICE_ID = '11111111-1111-4111-8111-111111111111';
const T0 = '2026-10-24T13:05:00.000Z';
const EMPTY_LISTS = { allergies: [], intolerances: [], preferences: [], careTeam: [] };
let counter = 0;
let db: HealthDb;
let clock: FixedClock;

beforeEach(async () => {
  db = new HealthDb(`test-profile-${counter++}`);
  await db.open();
  clock = new FixedClock(T0, 'America/Chicago');
});

afterEach(async () => {
  db.close();
  await Dexie.delete(db.name);
});

const repo = () => new DexieProfileRepository({ db, clock, deviceId: DEVICE_ID });

describe('DexieProfileRepository', () => {
  it('get() is undefined before the profile is created', async () => {
    expect(await repo().get()).toBeUndefined();
  });

  it('creates the singleton with stamped metadata and one change row', async () => {
    const saved = await repo().put({ id: 'patient-profile', surgeryDate: '2026-10-12', ...EMPTY_LISTS });
    expect(saved).toMatchObject({ id: 'patient-profile', createdAt: T0, updatedAt: T0, tz: 'America/Chicago', schemaVersion: 1 });
    expect(await repo().get()).toEqual(saved);
    expect(await db.changes.toArray()).toEqual([
      expect.objectContaining({ entity: 'profile', entityId: 'patient-profile', op: 'put', at: T0, deviceId: DEVICE_ID }),
    ]);
  });

  it('rejects another id and writes nothing', async () => {
    const wrong = { id: '3b241101-e2bb-4255-8caf-4136c566a962', ...EMPTY_LISTS } as unknown as PatientProfile;
    await expect(repo().put(wrong)).rejects.toBeInstanceOf(ZodError);
    expect(await db.profile.count()).toBe(0);
    expect(await db.changes.count()).toBe(0);
  });

  it('rejects a profile that fails the schema refinements and writes nothing', async () => {
    await expect(
      repo().put({ id: 'patient-profile', surgeryDate: '2026-10-12', dischargeDate: '2026-10-01', ...EMPTY_LISTS }),
    ).rejects.toBeInstanceOf(ZodError);
    expect(await db.profile.count()).toBe(0);
  });
});

describe('MetaRepository — spec 002 keys', () => {
  it('round-trips onboardingStep and ui.dismissedCards without change rows', async () => {
    const meta = new MetaRepository(db);
    expect(await meta.get('onboardingStep')).toBeUndefined();
    expect(await meta.get('ui.dismissedCards')).toBeUndefined();

    await meta.set('onboardingStep', 3);
    await meta.set('ui.dismissedCards', ['setup.surgeryDate', 'reversal:2026-11-30']);

    expect(await meta.get('onboardingStep')).toBe(3);
    expect(await meta.get('ui.dismissedCards')).toEqual(['setup.surgeryDate', 'reversal:2026-11-30']);
    expect(await db.changes.count()).toBe(0);
  });

  it('rejects an out-of-range onboardingStep or a malformed card list', async () => {
    const meta = new MetaRepository(db);
    await expect(meta.set('onboardingStep', 6 as never)).rejects.toBeInstanceOf(RangeError);
    await expect(meta.set('onboardingStep', 1.5 as never)).rejects.toBeInstanceOf(RangeError);
    await expect(meta.set('ui.dismissedCards', [1] as never)).rejects.toBeInstanceOf(TypeError);
    expect(await meta.get('onboardingStep')).toBeUndefined();
  });
});
