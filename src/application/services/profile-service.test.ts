import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ZodError } from 'zod';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import { ProfileValidationError } from './profile-service';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices({ locale: 'en-US' });
});

afterEach(async () => {
  // `profile.updated` makes the module registry reload its state; let that settle before the DB is deleted.
  await test.modules.refresh();
  await test.dispose();
});

const profileChanges = async () => (await test.db.changes.toArray()).filter((c) => c.entity === 'profile');
const step = () => test.repos.meta.get('onboardingStep');

describe('ProfileService.saveSetupStep (AC7, AC9, AC20)', () => {
  it('creates the row with empty lists on the first step and records the step', async () => {
    const saved = await test.services.profile.saveSetupStep('surgery', { procedureType: 'lar', surgeryDate: '2026-10-12' });

    expect(saved).toEqual({
      id: 'patient-profile',
      createdAt: '2026-10-24T13:05:00.000Z',
      updatedAt: '2026-10-24T13:05:00.000Z',
      tz: 'America/Chicago',
      schemaVersion: 1,
      procedureType: 'lar',
      surgeryDate: '2026-10-12',
      allergies: [],
      intolerances: [],
      preferences: [],
      careTeam: [],
    });
    expect(await test.repos.profile.get()).toEqual(saved);
    expect(await step()).toBe(1);
  });

  it('writes exactly one profile change row per write', async () => {
    await test.services.profile.saveSetupStep('surgery', { surgeryDate: '2026-10-12' });
    expect(await profileChanges()).toHaveLength(1);
    await test.services.profile.saveSetupStep('ostomy', { ostomy: 'none' });
    expect(await profileChanges()).toHaveLength(2);
  });

  it('skip on the first step creates the empty row and advances the step', async () => {
    const saved = await test.services.profile.saveSetupStep('surgery', {});
    expect(saved).toMatchObject({ id: 'patient-profile', allergies: [], intolerances: [], preferences: [], careTeam: [] });
    expect(saved.surgeryDate).toBeUndefined();
    expect(await step()).toBe(1);
    expect(await profileChanges()).toHaveLength(1);
  });

  it('skip on a later step saves no fields but advances the step', async () => {
    await test.services.profile.saveSetupStep('surgery', { surgeryDate: '2026-10-12' });
    const before = await test.repos.profile.get();

    await test.services.profile.saveSetupStep('ostomy', {});

    expect(await test.repos.profile.get()).toEqual(before);
    expect(await profileChanges()).toHaveLength(1);
    expect(await step()).toBe(2);
  });

  it('records step 3 for the stage step without saving profile fields', async () => {
    await test.services.profile.saveSetupStep('surgery', {});
    await test.services.profile.saveSetupStep('ostomy', {});
    await test.services.profile.saveSetupStep('stage', {});
    expect(await step()).toBe(3);
    expect(await profileChanges()).toHaveLength(1);
    await expect(test.services.profile.saveSetupStep('stage', { surgeryDate: '2026-10-12' })).rejects.toBeInstanceOf(TypeError);
  });

  it('never decreases the step index (Back then Next on an earlier step)', async () => {
    await test.services.profile.saveSetupStep('surgery', {});
    await test.services.profile.saveSetupStep('ostomy', {});
    await test.services.profile.saveSetupStep('stage', {});
    await test.services.profile.saveSetupStep('surgery', { surgeryDate: '2026-10-12' });
    expect(await step()).toBe(3);
    expect((await test.repos.profile.get())?.surgeryDate).toBe('2026-10-12');
  });

  it('keeps earlier answers when later steps are saved', async () => {
    await test.services.profile.saveSetupStep('surgery', { procedureType: 'apr', surgeryDate: '2026-10-12', dischargeDate: '2026-10-17' });
    await test.services.profile.saveSetupStep('ostomy', { ostomy: 'colostomy', ostomyTemporary: false });
    await test.services.profile.saveSetupStep('constraints', { intolerances: ['lactose'] });
    expect(await test.repos.profile.get()).toMatchObject({
      procedureType: 'apr',
      surgeryDate: '2026-10-12',
      dischargeDate: '2026-10-17',
      ostomy: 'colostomy',
      ostomyTemporary: false,
      intolerances: ['lactose'],
    });
    expect(await step()).toBe(4);
  });

  it('AC9: ostomy none removes ostomyTemporary and plannedReversalDate', async () => {
    await test.services.profile.saveSetupStep('ostomy', { ostomy: 'ileostomy', ostomyTemporary: true, plannedReversalDate: '2027-01-15' });
    const saved = await test.services.profile.saveSetupStep('ostomy', { ostomy: 'none' });
    expect(saved.ostomy).toBe('none');
    expect(saved).not.toHaveProperty('ostomyTemporary');
    expect(saved).not.toHaveProperty('plannedReversalDate');
  });

  it('AC9: ostomyTemporary not true removes plannedReversalDate', async () => {
    await test.services.profile.saveSetupStep('ostomy', { ostomy: 'ileostomy', ostomyTemporary: true, plannedReversalDate: '2027-01-15' });
    const saved = await test.services.profile.saveSetupStep('ostomy', { ostomyTemporary: false });
    expect(saved.ostomyTemporary).toBe(false);
    expect(saved).not.toHaveProperty('plannedReversalDate');
  });

  it('an undefined value in the patch clears the field', async () => {
    await test.services.profile.saveSetupStep('surgery', { surgeryDate: '2026-10-12', dischargeDate: '2026-10-17' });
    const saved = await test.services.profile.saveSetupStep('surgery', { dischargeDate: undefined });
    expect(saved).not.toHaveProperty('dischargeDate');
    expect(saved.surgeryDate).toBe('2026-10-12');
  });

  it('refreshes tz on each write', async () => {
    await test.services.profile.saveSetupStep('surgery', {});
    test.clock.setTz('Europe/London');
    const saved = await test.services.profile.saveSetupStep('ostomy', { ostomy: 'none' });
    expect(saved.tz).toBe('Europe/London');
  });

  describe('validation writes nothing', () => {
    it('AC6: surgery date after today (in clock.tz) → ProfileValidationError', async () => {
      const error = await test.services.profile.saveSetupStep('surgery', { surgeryDate: '2026-10-25' }).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ProfileValidationError);
      expect((error as ProfileValidationError).issues).toEqual(['profile.surgeryDate.afterToday']);
      expect(await test.repos.profile.get()).toBeUndefined();
      expect(await step()).toBeUndefined();
    });

    it('AC6: "today" follows clock.tz()', async () => {
      // 2026-10-24T13:05Z is already 2026-10-25 in Pacific/Kiritimati (UTC+14).
      test.clock.setTz('Pacific/Kiritimati');
      await expect(test.services.profile.saveSetupStep('surgery', { surgeryDate: '2026-10-25' })).resolves.toBeDefined();
    });

    it('AC5/AC10: date order → ProfileValidationError with the codes', async () => {
      await expect(
        test.services.profile.saveSetupStep('surgery', { surgeryDate: '2026-10-12', dischargeDate: '2026-10-11' }),
      ).rejects.toMatchObject({ issues: ['profile.dischargeDate.beforeSurgery'] });
      await test.services.profile.saveSetupStep('surgery', { surgeryDate: '2026-10-12' });
      await expect(
        test.services.profile.saveSetupStep('ostomy', { ostomy: 'ileostomy', ostomyTemporary: true, plannedReversalDate: '2026-10-01' }),
      ).rejects.toMatchObject({ issues: ['profile.plannedReversalDate.beforeSurgery'] });
      expect(await step()).toBe(1);
      expect(await profileChanges()).toHaveLength(1);
    });

    it('AC4: Other without a name fails the schema and writes nothing', async () => {
      await expect(test.services.profile.saveSetupStep('surgery', { procedureType: 'other' })).rejects.toBeInstanceOf(ZodError);
      expect(await test.repos.profile.get()).toBeUndefined();
      expect(await step()).toBeUndefined();
      expect(await profileChanges()).toHaveLength(0);
    });
  });

  describe('events', () => {
    it('emits profile.updated (no payload) after commit', async () => {
      const seen: unknown[] = [];
      test.events.on('profile.updated', async (event) => {
        seen.push({ event, committed: (await test.repos.profile.get())?.surgeryDate });
      });
      await test.services.profile.saveSetupStep('surgery', { surgeryDate: '2026-10-12' });
      await vi.waitFor(() => expect(seen).toEqual([{ event: { type: 'profile.updated' }, committed: '2026-10-12' }]));
    });

    it('emits nothing when validation fails or the transaction aborts', async () => {
      const handler = vi.fn();
      test.events.on('profile.updated', handler);
      await expect(test.services.profile.saveSetupStep('surgery', { surgeryDate: '2026-12-01' })).rejects.toThrow();

      const changesPrototype = Object.getPrototypeOf(test.db.changes) as { add: (...args: unknown[]) => Promise<unknown> };
      const spy = vi.spyOn(changesPrototype, 'add').mockRejectedValueOnce(new Error('disk error'));
      await expect(test.services.profile.saveSetupStep('surgery', { surgeryDate: '2026-10-12' })).rejects.toThrow('disk error');
      spy.mockRestore();

      expect(handler).not.toHaveBeenCalled();
      expect(await test.repos.profile.get()).toBeUndefined();
      expect(await step()).toBeUndefined();
    });

    it('emits nothing for a skip that writes no profile version', async () => {
      await test.services.profile.saveSetupStep('surgery', {});
      const handler = vi.fn();
      test.events.on('profile.updated', handler);
      await test.services.profile.saveSetupStep('ostomy', {});
      expect(handler).not.toHaveBeenCalled();
    });
  });
});

describe('ProfileService.completeOnboarding (AC21)', () => {
  it('sets onboardingCompletedAt = clock.now() and step 5 in one write', async () => {
    await test.services.profile.saveSetupStep('surgery', { surgeryDate: '2026-10-12' });
    test.clock.advance(5 * 60_000);
    const handler = vi.fn();
    test.events.on('profile.updated', handler);

    await test.services.profile.completeOnboarding();

    const profile = await test.repos.profile.get();
    expect(profile?.onboardingCompletedAt).toBe('2026-10-24T13:10:00.000Z');
    expect(profile?.surgeryDate).toBe('2026-10-12');
    expect(await step()).toBe(5);
    expect(await profileChanges()).toHaveLength(2);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('ProfileService.ensureOnboardingCompletedAfterImport (AC2)', () => {
  it('no profile → /setup/surgery and writes nothing', async () => {
    await expect(test.services.profile.ensureOnboardingCompletedAfterImport()).resolves.toBe('/setup/surgery');
    expect(await profileChanges()).toHaveLength(0);
    expect(await test.repos.profile.get()).toBeUndefined();
  });

  it('profile without onboardingCompletedAt → sets it to clock.now() and lands on /today', async () => {
    await test.repos.profile.put({
      id: 'patient-profile',
      surgeryDate: '2026-10-12',
      allergies: [],
      intolerances: [],
      preferences: [],
      careTeam: [],
    });
    test.clock.advance(60_000);
    const handler = vi.fn();
    test.events.on('profile.updated', handler);

    await expect(test.services.profile.ensureOnboardingCompletedAfterImport()).resolves.toBe('/today');

    const profile = await test.repos.profile.get();
    expect(profile?.onboardingCompletedAt).toBe('2026-10-24T13:06:00.000Z');
    expect(profile?.surgeryDate).toBe('2026-10-12');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('profile already completed → /today without a write', async () => {
    await test.repos.profile.put({
      id: 'patient-profile',
      onboardingCompletedAt: '2026-10-20T09:00:00.000Z',
      allergies: [],
      intolerances: [],
      preferences: [],
      careTeam: [],
    });
    const before = await test.db.changes.count();
    await expect(test.services.profile.ensureOnboardingCompletedAfterImport()).resolves.toBe('/today');
    expect(await test.db.changes.count()).toBe(before);
    expect((await test.repos.profile.get())?.onboardingCompletedAt).toBe('2026-10-20T09:00:00.000Z');
  });
});

describe('ProfileService.update (AC32–AC34)', () => {
  const settingsChanges = async () => (await test.db.changes.toArray()).filter((c) => c.entity === 'settings');

  beforeEach(async () => {
    await test.services.profile.saveSetupStep('surgery', { procedureType: 'lar', surgeryDate: '2026-10-12', dischargeDate: '2026-10-17' });
    await test.services.profile.saveSetupStep('ostomy', { ostomy: 'ileostomy', ostomyTemporary: true, plannedReversalDate: '2027-01-15' });
    await test.services.profile.completeOnboarding();
  });

  it('AC34: writes one profile version (one change row) and emits profile.updated after commit', async () => {
    const before = (await profileChanges()).length;
    const seen: (string | undefined)[] = [];
    test.events.on('profile.updated', async () => {
      seen.push((await test.repos.profile.get())?.dischargeDate);
    });
    test.clock.advance(60_000);

    const result = await test.services.profile.update({ dischargeDate: '2026-10-18' });

    expect(result.profile.dischargeDate).toBe('2026-10-18');
    expect(result.profile.updatedAt).toBe('2026-10-24T13:06:00.000Z');
    expect(result).not.toHaveProperty('checkInsNowAskAbout');
    expect(await profileChanges()).toHaveLength(before + 1);
    await vi.waitFor(() => expect(seen).toEqual(['2026-10-18']));
  });

  it('clearing a field removes it', async () => {
    const { profile } = await test.services.profile.update({ dischargeDate: undefined });
    expect(profile).not.toHaveProperty('dischargeDate');
    expect(await test.repos.profile.get()).not.toHaveProperty('dischargeDate');
  });

  it('keeps onboardingCompletedAt and the care team', async () => {
    const before = await test.repos.profile.get();
    const { profile } = await test.services.profile.update({ intolerances: ['lactose'] });
    expect(profile.onboardingCompletedAt).toBe(before?.onboardingCompletedAt);
    expect(profile.careTeam).toEqual(before?.careTeam);
  });

  it('AC32: an ostomy change clears the ostomy/bowel overrides in the same transaction', async () => {
    await test.services.settings.update({ modules: { ostomy: true, bowel: true } });
    const settingsBefore = (await settingsChanges()).length;
    const profileBefore = (await profileChanges()).length;
    const events: string[] = [];
    test.events.on('profile.updated', () => void events.push('profile.updated'));
    test.events.on('settings.updated', () => void events.push('settings.updated'));
    test.clock.advance(60_000);

    const result = await test.services.profile.update({ ostomy: 'none' });

    expect(result.checkInsNowAskAbout).toBe('bowel');
    expect(result.profile).not.toHaveProperty('ostomyTemporary');
    expect(result.profile).not.toHaveProperty('plannedReversalDate');
    expect((await test.services.settings.get()).modules).toEqual({});
    const newProfileRows = (await profileChanges()).slice(profileBefore);
    const newSettingsRows = (await settingsChanges()).slice(settingsBefore);
    expect(newProfileRows).toHaveLength(1);
    expect(newSettingsRows).toHaveLength(1);
    // One transaction: both change rows carry the same `at`.
    expect(newSettingsRows[0]?.at).toBe(newProfileRows[0]?.at);
    expect(events).toEqual(['profile.updated', 'settings.updated']);
  });

  it('AC32: keeps unrelated module overrides when clearing', async () => {
    await test.services.settings.update({ modules: { bowel: false, exercise: true } });
    await test.services.profile.update({ ostomy: 'colostomy' });
    expect((await test.services.settings.get()).modules).toEqual({ exercise: true });
  });

  it('AC32: none → ostomy returns the ostomy variant', async () => {
    await test.services.profile.update({ ostomy: 'none' });
    const result = await test.services.profile.update({ ostomy: 'colostomy' });
    expect(result.checkInsNowAskAbout).toBe('ostomy');
  });

  it('an ostomy change with no overrides writes no settings row and emits no settings.updated', async () => {
    const settingsBefore = (await settingsChanges()).length;
    const handler = vi.fn();
    test.events.on('settings.updated', handler);
    const result = await test.services.profile.update({ ostomy: 'none' });
    expect(result.checkInsNowAskAbout).toBe('bowel');
    expect(await settingsChanges()).toHaveLength(settingsBefore);
    expect(handler).not.toHaveBeenCalled();
  });

  it('an unchanged ostomy keeps the overrides', async () => {
    await test.services.settings.update({ modules: { ostomy: false, bowel: true } });
    const handler = vi.fn();
    test.events.on('settings.updated', handler);
    const result = await test.services.profile.update({ ostomy: 'ileostomy', procedureType: 'colectomy' });
    expect(result).not.toHaveProperty('checkInsNowAskAbout');
    expect((await test.services.settings.get()).modules).toEqual({ ostomy: false, bowel: true });
    expect(handler).not.toHaveBeenCalled();
  });

  it('AC33: validation failures (same rules as setup) write nothing and emit nothing', async () => {
    await test.services.settings.update({ modules: { ostomy: true } });
    const before = { profile: await test.repos.profile.get(), changes: await test.db.changes.count() };
    const handler = vi.fn();
    test.events.on('profile.updated', handler);
    test.events.on('settings.updated', handler);

    await expect(test.services.profile.update({ surgeryDate: '2026-10-25' })).rejects.toBeInstanceOf(ProfileValidationError);
    await expect(test.services.profile.update({ dischargeDate: '2026-10-01' })).rejects.toMatchObject({
      issues: ['profile.dischargeDate.beforeSurgery'],
    });
    await expect(test.services.profile.update({ plannedReversalDate: '2026-10-01' })).rejects.toMatchObject({
      issues: ['profile.plannedReversalDate.beforeSurgery'],
    });
    await expect(test.services.profile.update({ procedureType: 'other' })).rejects.toBeInstanceOf(ZodError);
    await expect(test.services.profile.update({ ostomy: 'none', allergies: Array.from({ length: 51 }, (_, i) => `f${i}`) })).rejects.toBeInstanceOf(
      ZodError,
    );

    expect(await test.repos.profile.get()).toEqual(before.profile);
    expect(await test.db.changes.count()).toBe(before.changes);
    expect((await test.services.settings.get()).modules).toEqual({ ostomy: true });
    expect(handler).not.toHaveBeenCalled();
  });
});

describe('ProfileService.dismissCard (AC37–AC39)', () => {
  it('appends the card id to meta ui.dismissedCards, idempotently, without change rows', async () => {
    const before = await test.db.changes.count();
    await test.services.profile.dismissCard('setup.surgeryDate');
    await test.services.profile.dismissCard('reversal:2026-11-30');
    await test.services.profile.dismissCard('setup.surgeryDate');
    expect(await test.repos.meta.get('ui.dismissedCards')).toEqual(['setup.surgeryDate', 'reversal:2026-11-30']);
    expect(await test.db.changes.count()).toBe(before);
  });
});

describe('surgeryDate ≤ today is checked only when the date is entered or changed (review 002 #2)', () => {
  beforeEach(async () => {
    // 2026-10-24T12:00Z = 2026-10-25 01:00 in Pacific/Auckland, 2026-10-24 05:00 in America/Los_Angeles.
    test.clock.set('2026-10-24T12:00:00.000Z');
    test.clock.setTz('Pacific/Auckland');
    await test.services.profile.saveSetupStep('surgery', { surgeryDate: '2026-10-25' });
    test.clock.setTz('America/Los_Angeles');
  });

  it('after travel, unrelated writes still succeed', async () => {
    await expect(test.services.profile.addCareMember({ name: 'Ann', role: 'gp', phone: '555-0100' })).resolves.toBeDefined();
    await expect(test.services.profile.saveSetupStep('constraints', { intolerances: ['lactose'] })).resolves.toBeDefined();
    await expect(test.services.profile.update({ dischargeDate: '2026-10-26' })).resolves.toBeDefined();
    await expect(test.services.profile.completeOnboarding()).resolves.toBeUndefined();
    expect((await test.repos.profile.get())?.surgeryDate).toBe('2026-10-25');
  });

  it('re-saving the same surgery date is not re-checked', async () => {
    await expect(test.services.profile.update({ surgeryDate: '2026-10-25', procedureType: 'lar' })).resolves.toBeDefined();
  });

  it('entering a different date after today is still blocked (AC6)', async () => {
    await expect(test.services.profile.update({ surgeryDate: '2026-10-26' })).rejects.toMatchObject({ issues: ['profile.surgeryDate.afterToday'] });
    // Changing to a past date works; changing back to 2026-10-25 is a change again, so in LA it is after today.
    await expect(test.services.profile.saveSetupStep('surgery', { surgeryDate: '2026-10-24' })).resolves.toBeDefined();
    await expect(test.services.profile.saveSetupStep('surgery', { surgeryDate: '2026-10-25' })).rejects.toBeInstanceOf(ProfileValidationError);
  });

  it('static date-order rules still apply on every write', async () => {
    await expect(test.services.profile.update({ dischargeDate: '2026-10-20' })).rejects.toMatchObject({
      issues: ['profile.dischargeDate.beforeSurgery'],
    });
  });
});
