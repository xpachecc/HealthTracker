// Spec 006 C2: DailyHealthService.patch / delete / restore — T3 (service), T5, T14 (service), T19 (service), T20,
// AC21 notes limit, alert cascade with spec 005 B6 re-homing. Fixed clock: 2026-10-24 20:30 Chicago.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { redFlagAlertFields, RedFlagRules } from '../../domain/alerts/red-flag-provider';
import type { RedFlagHit } from '../../domain/alerts/red-flag-rules';
import { fluidAutoMl, effectiveFluidMl } from '../../domain/aggregates/daily-aggregates';
import { buildMealItem } from '../../test/factories/meal';
import { FixedClock } from '../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import type { DomainEvent } from '../events/domain-events';
import { FutureCheckInDateError } from './daily-health-service';

const NOW = '2026-10-25T01:30:00.000Z';
const D = '2026-10-24';
let test: TestServices;
let events: DomainEvent[];

beforeEach(async () => {
  test = await createTestServices({ clock: new FixedClock(NOW, 'America/Chicago') });
  events = [];
  test.events.on('dailyHealth.saved', (e) => void events.push(e));
});

afterEach(async () => {
  await test.dispose();
});

const svc = () => test.services.dailyHealth;
const rowsOf = (date = D) => test.db.dailyHealth.where('localDate').equals(date).toArray();

async function checkInAlert(rowId: string, ruleId: 'redflag.fever' | 'redflag.severe_pain' = 'redflag.fever') {
  const hit: Pick<RedFlagHit, 'ruleId' | 'messageKey' | 'params'> =
    ruleId === 'redflag.fever'
      ? { ruleId, messageKey: 'redflag.fever.temperature', params: { value: '38.3', unit: 'c' } }
      : { ruleId, messageKey: 'redflag.severe_pain.checkin', params: { severity: '9' } };
  return test.repos.alerts.put({
    id: crypto.randomUUID(),
    ...redFlagAlertFields(RedFlagRules, {
      ...hit,
      relatedType: 'daily_health',
      relatedId: rowId,
      localDate: D,
      dedupKey: `${ruleId}:${D}`,
    }),
  });
}

describe('patch — T3 autosave create/update (AC3)', () => {
  it('creates the row on the first value with the device zone, then merges field by field', async () => {
    const created = await svc().patch(D, { overall: 6 });
    expect(created).toMatchObject({ localDate: D, overall: 6, tz: 'America/Chicago', createdAt: NOW });
    test.clock.advance(1000);
    const updated = await svc().patch(D, { pain: 3, sleepHours: 7.5 });
    expect(updated).toMatchObject({ id: created?.id, overall: 6, pain: 3, sleepHours: 7.5 });
    expect(await rowsOf()).toHaveLength(1);
    // "Reload keeps data": the stored row is the returned row.
    expect(await test.repos.dailyHealth.getByLocalDate(D)).toEqual(updated);
  });

  it('undefined clears a field; other fields stay', async () => {
    await svc().patch(D, { overall: 6, pain: 3 });
    const row = await svc().patch(D, { pain: undefined });
    expect(row?.pain).toBeUndefined();
    expect('pain' in (row ?? {})).toBe(false);
    expect(row?.overall).toBe(6);
  });

  it('one change row per patch; no event and no red flags (AC27)', async () => {
    const before = await test.db.changes.count();
    await svc().patch(D, { temperature: { value: 39.2, unit: 'c' }, pain: 9 });
    await svc().patch(D, { bmCount: 0, gasPassed: false });
    expect((await test.db.changes.count()) - before).toBe(2);
    expect(events).toEqual([]);
    expect(await test.db.alerts.count()).toBe(0);
  });

  it('keeps the creation zone when edited from another zone', async () => {
    await svc().patch(D, { overall: 6 });
    test.clock.setTz('Europe/London');
    expect((await svc().patch(D, { pain: 2 }))?.tz).toBe('America/Chicago');
  });

  it('bmCount 0 clears a stored Bristol type (AC11)', async () => {
    await svc().patch(D, { bmCount: 2, bristolType: 4 });
    const row = await svc().patch(D, { bmCount: 0 });
    expect(row).toMatchObject({ bmCount: 0 });
    expect(row?.bristolType).toBeUndefined();
  });

  it('blank notes count as cleared; ostomyOutput with no sub-field is dropped', async () => {
    const row = await svc().patch(D, { overall: 5, notes: '   ', ostomyOutput: { emptyings: undefined } });
    expect(row?.notes).toBeUndefined();
    expect(row?.ostomyOutput).toBeUndefined();
  });

  it('invalid values are rejected and nothing is written', async () => {
    await expect(svc().patch(D, { weight: { value: 19.9, unit: 'kg' } })).rejects.toThrow();
    await expect(svc().patch(D, { sleepQuality: 5 })).rejects.toThrow();
    expect(await test.db.dailyHealth.count()).toBe(0);
  });

  it('a future date is refused (B3); an invalid date is rejected', async () => {
    await expect(svc().patch('2026-10-25', { overall: 5 })).rejects.toBeInstanceOf(FutureCheckInDateError);
    await expect(svc().patch('2026-02-30', { overall: 5 })).rejects.toThrow();
    expect(await test.db.dailyHealth.count()).toBe(0);
    expect(await svc().patch('2026-01-02', { overall: 5 })).toMatchObject({ localDate: '2026-01-02' });
  });
});

describe('notes (AC21)', () => {
  it('saves up to 2,000 characters; 2,001 is rejected', async () => {
    expect((await svc().patch(D, { notes: 'n'.repeat(2000) }))?.notes).toHaveLength(2000);
    await expect(svc().patch(D, { notes: 'n'.repeat(2001) })).rejects.toThrow();
  });
});

describe('T5 — clear all → soft delete; revive the same row (AC5)', () => {
  it('clearing the last measure soft-deletes; setting a field revives the same id from the patch alone', async () => {
    const created = await svc().patch(D, { overall: 6, pain: 3 });
    expect(await svc().patch(D, { overall: undefined, pain: undefined })).toBeUndefined();
    expect(await test.repos.dailyHealth.getByLocalDate(D)).toBeUndefined();
    const tombstone = await test.repos.dailyHealth.getByLocalDate(D, { includeDeleted: true });
    expect(tombstone?.deletedAt).toBe(NOW);
    test.clock.advance(5000);
    const revived = await svc().patch(D, { mood: 7 });
    expect(revived?.id).toBe(created?.id);
    expect(revived?.deletedAt).toBeUndefined();
    expect(revived).toMatchObject({ mood: 7 });
    expect(revived?.overall).toBeUndefined();
    expect(await rowsOf()).toHaveLength(1);
  });

  it('a clearing patch on a date without a row writes nothing', async () => {
    const before = await test.db.changes.count();
    expect(await svc().patch(D, { pain: undefined })).toBeUndefined();
    expect(await test.db.dailyHealth.count()).toBe(0);
    expect(await test.db.changes.count()).toBe(before);
  });

  it('clearing soft-deletes the row’s alerts with it; reviving restores them', async () => {
    const row = await svc().patch(D, { temperature: { value: 38.3, unit: 'c' } });
    const alert = await checkInAlert(row?.id ?? '');
    await svc().patch(D, { temperature: undefined });
    expect((await test.repos.alerts.get(alert.id, { includeDeleted: true }))?.deletedAt).toBe(NOW);
    await svc().patch(D, { temperature: { value: 38.3, unit: 'c' } });
    expect((await test.repos.alerts.get(alert.id))?.deletedAt).toBeUndefined();
  });
});

describe('T19 / T20 — fluid override (AC19, AC20)', () => {
  async function drink(ml: number, eatenAt = '2026-10-24T15:00:00.000Z') {
    await test.repos.meals.put({
      id: crypto.randomUUID(),
      eatenAt,
      mealType: 'drink',
      items: [buildMealItem({ id: crypto.randomUUID(), unit: 'ml', quantity: ml, isFluid: true })],
    });
  }
  const effective = async () => {
    const auto = fluidAutoMl(await test.repos.meals.listByLocalDate(D), D).ml;
    return { auto, effective: effectiveFluidMl(auto, await test.repos.dailyHealth.getByLocalDate(D)) };
  };

  it('T19: set override 1,200 → effective 1,200; reset removes it', async () => {
    await drink(900);
    expect((await svc().patch(D, { fluidMlOverride: 1200 }))?.fluidMlOverride).toBe(1200);
    expect(await effective()).toEqual({ auto: 900, effective: 1200 });
    await svc().patch(D, { overall: 5 });
    const reset = await svc().patch(D, { fluidMlOverride: undefined });
    expect(reset?.fluidMlOverride).toBeUndefined();
    expect(await effective()).toEqual({ auto: 900, effective: 900 });
  });

  it('T20: a later drink updates the auto figure; the override stays effective and the row is untouched', async () => {
    await drink(900);
    const row = await svc().patch(D, { fluidMlOverride: 1200 });
    await drink(250, '2026-10-24T23:00:00.000Z');
    expect(await effective()).toEqual({ auto: 1150, effective: 1200 });
    expect(await test.repos.dailyHealth.getByLocalDate(D)).toEqual(row);
  });
});

describe('T14 service part — profile ostomy change leaves rows untouched (AC14)', () => {
  it('rows stay byte-identical after switching the profile to an ostomy', async () => {
    await test.services.profile.saveSetupStep('ostomy', { ostomy: 'none' });
    const bowel = await svc().patch('2026-10-23', { bmCount: 1, bristolType: 4, gasPassed: true });
    await test.services.profile.update({ ostomy: 'ileostomy', ostomyTemporary: true });
    expect(await test.repos.dailyHealth.getByLocalDate('2026-10-23')).toEqual(bowel);
  });
});

describe('delete / restore — alert cascade (Technical Design; spec 005 B6 re-homing)', () => {
  it('delete soft-deletes the row and its alerts with one deletedAt; restore brings both back', async () => {
    const row = await svc().patch(D, { temperature: { value: 38.3, unit: 'c' }, pain: 9 });
    const fever = await checkInAlert(row?.id ?? '');
    const pain = await checkInAlert(row?.id ?? '', 'redflag.severe_pain');
    test.clock.advance(1000);
    await svc().delete(D);
    const deletedAt = (await test.repos.dailyHealth.getByLocalDate(D, { includeDeleted: true }))?.deletedAt;
    expect(deletedAt).toBe('2026-10-25T01:30:01.000Z');
    for (const a of [fever, pain]) {
      expect((await test.repos.alerts.get(a.id, { includeDeleted: true }))?.deletedAt).toBe(deletedAt);
    }
    await svc().restore(D);
    expect((await test.repos.dailyHealth.getByLocalDate(D))?.id).toBe(row?.id);
    expect(await test.repos.alerts.get(fever.id)).toBeDefined();
    expect(await test.repos.alerts.get(pain.id)).toBeDefined();
    expect(events).toEqual([]);
  });

  it('delete of a date without a live row does nothing; restore with a live row does nothing', async () => {
    await svc().delete(D);
    await svc().patch(D, { overall: 4 });
    await svc().restore(D);
    expect(await rowsOf()).toHaveLength(1);
  });

  it('a check-in fever alert moves to a same-day Fever symptom instead of being deleted', async () => {
    const row = await svc().patch(D, { temperature: { value: 38.3, unit: 'c' } });
    const alert = await checkInAlert(row?.id ?? '');
    await test.repos.alerts.put({ ...alert, status: 'read', readAt: NOW });
    const { reactions } = await test.services.reactions.logReaction({
      observedAt: '2026-10-24T18:00:00.000Z',
      mealIds: [],
      notFoodRelated: true,
      symptoms: [{ code: 'systemic.fever', severity: 5 }],
    });
    expect(await test.db.alerts.count()).toBe(1); // shared dedupKey: no second alert
    await svc().delete(D);
    const moved = await test.repos.alerts.get(alert.id);
    expect(moved).toMatchObject({
      relatedType: 'reaction',
      relatedId: reactions[0]?.id,
      dedupKey: `redflag.fever:${D}`,
      status: 'read',
      readAt: NOW,
      message: alert.message,
    });
    // Undo: the row comes back; the alert stays with the reaction (never two live alerts per rule/day).
    await svc().restore(D);
    expect(await test.db.alerts.count()).toBe(1);
    expect((await test.repos.alerts.get(alert.id))?.relatedType).toBe('reaction');
  });
});

describe('T32 service part — midnight crossing keeps the route date (AC32)', () => {
  it('after midnight, patch and finish for the previous date still edit that date’s row', async () => {
    test.clock.set('2026-10-25T04:59:00.000Z'); // 23:59 Chicago, Oct 24
    const before = await svc().patch(D, { overall: 6 });
    test.clock.set('2026-10-25T05:01:00.000Z'); // 00:01 Chicago, Oct 25
    expect(svc().today()).toBe('2026-10-25');
    const after = await svc().patch(D, { pain: 9 });
    expect(after).toMatchObject({ id: before?.id, localDate: D, overall: 6, pain: 9 });
    expect(await test.repos.dailyHealth.getByLocalDate('2026-10-25')).toBeUndefined();
    const { redFlags } = await svc().finish(D);
    expect(redFlags.map((a) => a.dedupKey)).toEqual(['redflag.severe_pain:2026-10-24']);
  });
});
