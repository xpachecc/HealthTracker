// Spec 006 C3: DailyHealthService.finish — T22 service part (alert fields), T23, T24/T25 via the service (run dedup),
// T26, T27 part (patch emits nothing; finish emits once after commit), T28, T29 (shared fever dedup with a 005
// symptom alert; notice only while unread), meta.lastCheckInEvalAt, edit re-check (spec 005 B6).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FixedClock } from '../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import type { DomainEvent } from '../events/domain-events';

const NOW = '2026-10-25T01:30:00.000Z'; // 2026-10-24 20:30 Chicago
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
const liveRedFlags = async () => (await test.repos.alerts.all()).filter((a) => a.kind === 'red_flag');
const setModules = async (modules: { bowel?: boolean; ostomy?: boolean }) => {
  await test.services.settings.update({ modules });
  await test.modules.refresh();
};

describe('T22 — fever from a check-in temperature (AC22)', () => {
  it('38.3 °C → one unread static red-flag Alert with the AC22 fields; notice shown', async () => {
    const row = await svc().patch(D, { temperature: { value: 38.3, unit: 'c' } });
    const result = await svc().finish(D);
    expect(result.showNotice).toBe(true);
    expect(result.redFlags).toHaveLength(1);
    expect(result.redFlags[0]).toMatchObject({
      kind: 'red_flag',
      source: 'static',
      status: 'unread',
      relatedType: 'daily_health',
      relatedId: row?.id,
      ruleId: 'redflag.fever',
      messageKey: 'redflag.fever.temperature',
      messageParams: { value: '38.3', unit: 'c' },
      dedupKey: 'redflag.fever:2026-10-24',
      message: 'Noted: temperature 38.3 °C. Consider mentioning it to your care team.',
    });
    expect(await liveRedFlags()).toHaveLength(1);
  });

  it('101.0 °F fires with the unit kept; 37.9 °C and 100.3 °F do nothing', async () => {
    await svc().patch(D, { temperature: { value: 101, unit: 'f' } });
    expect((await svc().finish(D)).redFlags[0]?.message).toBe(
      'Noted: temperature 101.0 °F. Consider mentioning it to your care team.',
    );
    await test.dispose();
    test = await createTestServices({ clock: new FixedClock(NOW, 'America/Chicago') });
    await svc().patch(D, { temperature: { value: 37.9, unit: 'c' } });
    expect(await svc().finish(D)).toEqual({ redFlags: [], showNotice: false });
    await svc().patch(D, { temperature: { value: 100.3, unit: 'f' } });
    expect(await svc().finish(D)).toEqual({ redFlags: [], showNotice: false });
    expect(await test.db.alerts.count()).toBe(0);
  });
});

describe('T23 — check-in pain (AC23)', () => {
  it('pain 8 fires with the check-in wording; 7 does not', async () => {
    await svc().patch(D, { pain: 7 });
    expect((await svc().finish(D)).redFlags).toEqual([]);
    await svc().patch(D, { pain: 8 });
    const { redFlags } = await svc().finish(D);
    expect(redFlags.map((a) => [a.messageKey, a.message])).toEqual([
      ['redflag.severe_pain.checkin', 'Noted: pain at 8/10. Consider mentioning it to your care team.'],
    ]);
  });
});

describe('T24 / T25 — no BM and no gas, bowel module (AC24, AC25)', () => {
  const noBmNoGas = { bmCount: 0, gasPassed: false } as const;

  it('3 consecutive days fire on D keyed on D − 2; a 4th day creates nothing new', async () => {
    await setModules({ bowel: true, ostomy: false });
    await svc().patch('2026-10-22', noBmNoGas);
    await svc().patch('2026-10-23', noBmNoGas);
    await svc().patch(D, noBmNoGas);
    const { redFlags } = await svc().finish(D);
    expect(redFlags.map((a) => [a.dedupKey, a.messageParams])).toEqual([
      ['redflag.no_bm_gas:2026-10-22', { days: '3' }],
    ]);
    // Next day: the run grows to 4 → same run start → no second Alert (the unread one shows again).
    test.clock.advance(24 * 3_600_000);
    await svc().patch('2026-10-25', noBmNoGas);
    const again = await svc().finish('2026-10-25');
    expect(again.redFlags.map((a) => a.id)).toEqual(redFlags.map((a) => a.id));
    expect(await liveRedFlags()).toHaveLength(1);
  });

  it('editing yesterday into a run that ends today is evaluated for today (datesToReevaluate)', async () => {
    await setModules({ bowel: true, ostomy: false });
    await svc().patch('2026-10-22', noBmNoGas);
    await svc().patch(D, noBmNoGas);
    await svc().patch('2026-10-23', { bmCount: 1 });
    expect((await svc().finish('2026-10-23')).redFlags).toEqual([]);
    await svc().patch('2026-10-23', noBmNoGas);
    const { redFlags } = await svc().finish('2026-10-23');
    expect(redFlags.map((a) => a.dedupKey)).toEqual(['redflag.no_bm_gas:2026-10-22']);
  });

  it('a gap day or gas unanswered does not fire', async () => {
    await setModules({ bowel: true, ostomy: false });
    await svc().patch('2026-10-22', noBmNoGas);
    await svc().patch('2026-10-23', { bmCount: 0 });
    await svc().patch(D, noBmNoGas);
    expect((await svc().finish(D)).redFlags).toEqual([]);
  });
});

describe('T26 — ostomy module, N = 1 (AC26)', () => {
  it('0 emptyings and no gas today → redflag.no_output_gas, days 1', async () => {
    await setModules({ bowel: false, ostomy: true });
    await svc().patch(D, { ostomyOutput: { emptyings: 0 }, gasPassed: false });
    const { redFlags } = await svc().finish(D);
    expect(redFlags.map((a) => [a.ruleId, a.messageKey, a.messageParams, a.message])).toEqual([
      [
        'redflag.no_bm_gas',
        'redflag.no_output_gas',
        { days: '1' },
        'Noted: no ostomy output or gas today. Consider mentioning it to your care team.',
      ],
    ]);
  });
});

describe('T27 part — events only from finish, after commit (AC27)', () => {
  it('patch emits nothing; finish emits dailyHealth.saved once, after the Alert is committed', async () => {
    const seen: number[] = [];
    test.events.on('dailyHealth.saved', () => {
      void test.db.alerts.count().then((n) => seen.push(n));
    });
    const row = await svc().patch(D, { pain: 9 });
    await svc().patch(D, { mood: 4 });
    expect(events).toEqual([]);
    await svc().finish(D);
    expect(events).toEqual([{ type: 'dailyHealth.saved', id: row?.id, localDate: D }]);
    await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(seen).toEqual([1]);
  });

  it('finish records meta.lastCheckInEvalAt; a date without a row evaluates and emits nothing', async () => {
    expect(await svc().finish(D)).toEqual({ redFlags: [], showNotice: false });
    expect(events).toEqual([]);
    expect(await test.repos.meta.get('lastCheckInEvalAt')).toBeUndefined();
    await svc().patch(D, { overall: 5 });
    await svc().finish(D);
    expect(await test.repos.meta.get('lastCheckInEvalAt')).toBe(NOW);
  });

  it('is idempotent: a second finish creates nothing and reshows the unread Alert', async () => {
    await svc().patch(D, { pain: 9 });
    const first = await svc().finish(D);
    const second = await svc().finish(D);
    expect(second.redFlags.map((a) => a.id)).toEqual(first.redFlags.map((a) => a.id));
    expect(await test.db.alerts.count()).toBe(1);
  });
});

describe('T28 — recency guard (AC28)', () => {
  it('a qualifying edit 3 days back is not evaluated; yesterday is', async () => {
    await svc().patch('2026-10-21', { pain: 9 });
    expect((await svc().finish('2026-10-21')).redFlags).toEqual([]);
    await svc().patch('2026-10-23', { pain: 9 });
    expect((await svc().finish('2026-10-23')).redFlags.map((a) => a.dedupKey)).toEqual([
      'redflag.severe_pain:2026-10-23',
    ]);
  });
});

describe('T29 — shared fever dedup with a spec 005 Fever symptom (AC29)', () => {
  async function feverSymptom() {
    return test.services.reactions.logReaction({
      observedAt: '2026-10-24T22:00:00.000Z',
      mealIds: [],
      notFoodRelated: true,
      symptoms: [{ code: 'systemic.fever', severity: 5 }],
    });
  }

  it('an unread Fever-symptom Alert blocks a second Alert and the notice reshows it', async () => {
    const { redFlags: fromReaction } = await feverSymptom();
    await svc().patch(D, { temperature: { value: 38.6, unit: 'c' } });
    const { redFlags, showNotice } = await svc().finish(D);
    expect(redFlags.map((a) => a.id)).toEqual(fromReaction.map((a) => a.id));
    expect(showNotice).toBe(true);
    expect(await liveRedFlags()).toHaveLength(1);
  });

  it('once read, it still blocks a second Alert but the notice does not show', async () => {
    const { redFlags: fromReaction } = await feverSymptom();
    await test.services.alerts.markRead(fromReaction.map((a) => a.id));
    await svc().patch(D, { temperature: { value: 38.6, unit: 'c' } });
    expect(await svc().finish(D)).toEqual({ redFlags: [], showNotice: false });
    expect(await liveRedFlags()).toHaveLength(1);
  });
});

describe('edits never delete an Alert; re-check moves it when another entry qualifies (spec 005 B6)', () => {
  it('lowering the temperature keeps the check-in Alert when nothing else qualifies', async () => {
    await svc().patch(D, { temperature: { value: 38.6, unit: 'c' } });
    const [alert] = (await svc().finish(D)).redFlags;
    await svc().patch(D, { temperature: { value: 37.0, unit: 'c' } });
    expect(await svc().finish(D)).toEqual({ redFlags: [], showNotice: false });
    expect(await test.repos.alerts.get(alert?.id ?? '')).toMatchObject({ relatedType: 'daily_health' });
  });

  it('…and moves it to a same-day Fever symptom that still qualifies', async () => {
    await svc().patch(D, { temperature: { value: 38.6, unit: 'c' } });
    const [alert] = (await svc().finish(D)).redFlags;
    const { reactions } = await test.services.reactions.logReaction({
      observedAt: '2026-10-24T22:00:00.000Z',
      mealIds: [],
      notFoodRelated: true,
      symptoms: [{ code: 'systemic.fever', severity: 5 }],
    });
    await svc().patch(D, { temperature: undefined, overall: 5 });
    await svc().finish(D);
    expect(await test.repos.alerts.get(alert?.id ?? '')).toMatchObject({
      relatedType: 'reaction',
      relatedId: reactions[0]?.id,
    });
    expect(await liveRedFlags()).toHaveLength(1);
  });
});
