// Spec 006 C4 / T27: an app killed after autosave (no finish) gets its check-in red flags on the next app.started
// (or day.rolledOver) reconcile; the Alert is the unread compact notice on Today; idempotent; no event.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FixedClock } from '../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import type { DomainEvent } from '../events/domain-events';
import { reconcileCheckIns } from './checkin-reconcile';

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

const reconcile = () => reconcileCheckIns({ dailyHealth: test.repos.dailyHealth, service: test.services.dailyHealth });

describe('check-in reconcile (T27, AC27)', () => {
  it('app.started evaluates a check-in saved without finish; the Alert is the unread Today notice; no event', async () => {
    await test.services.dailyHealth.patch(D, { temperature: { value: 38.4, unit: 'c' } });
    expect(await test.repos.alerts.listUnreadRedFlags()).toEqual([]);
    test.clock.advance(60_000); // the app is reopened a minute later
    await test.reconciler.run('app.started');
    const unread = await test.repos.alerts.listUnreadRedFlags();
    expect(unread.map((a) => [a.dedupKey, a.message])).toEqual([
      ['redflag.fever:2026-10-24', 'Noted: temperature 38.4 °C. Consider mentioning it to your care team.'],
    ]);
    expect(events).toEqual([]);
    expect(await test.repos.meta.get('lastCheckInEvalAt')).toBe('2026-10-25T01:31:00.000Z');
  });

  it('a second run is idempotent (no duplicate, nothing re-evaluated)', async () => {
    await test.services.dailyHealth.patch(D, { pain: 9 });
    await reconcile();
    const before = await test.db.changes.count();
    await reconcile();
    expect(await test.db.alerts.count()).toBe(1);
    expect(await test.db.changes.count()).toBe(before);
  });

  it('rows already evaluated by finish are re-evaluated without creating anything new', async () => {
    await test.services.dailyHealth.patch(D, { pain: 9 });
    await test.services.dailyHealth.finish(D);
    const before = await test.db.alerts.count();
    test.clock.advance(1000);
    await reconcile();
    expect(await test.db.alerts.count()).toBe(before);
    expect(events).toHaveLength(1); // only the finish; reconcile emits nothing
  });

  it('covers today − 2 … today (extended window) and nothing older', async () => {
    await test.services.dailyHealth.patch('2026-10-22', { pain: 9 });
    await test.services.dailyHealth.patch('2026-10-21', { pain: 9 });
    await reconcile();
    expect((await test.repos.alerts.listUnreadRedFlags()).map((a) => a.dedupKey)).toEqual([
      'redflag.severe_pain:2026-10-22',
    ]);
  });

  it('day.rolledOver also runs it: yesterday’s unfinished check-in is evaluated after midnight', async () => {
    await test.services.dailyHealth.patch(D, { pain: 8 });
    test.clock.set('2026-10-25T06:00:00.000Z'); // 01:00 Chicago, Oct 25
    await test.reconciler.run('day.rolledOver');
    expect((await test.repos.alerts.listUnreadRedFlags()).map((a) => a.dedupKey)).toEqual([
      'redflag.severe_pain:2026-10-24',
    ]);
  });

  it('review 006 SF-1: a date whose finish never ran is evaluated even after another date was finished', async () => {
    await test.services.dailyHealth.patch('2026-10-23', { temperature: { value: 38.6, unit: 'c' } });
    test.clock.advance(60_000);
    await test.services.dailyHealth.patch(D, { overall: 5 });
    await test.services.dailyHealth.finish(D); // moves meta.lastCheckInEvalAt past yesterday's updatedAt
    await reconcile();
    expect((await test.repos.alerts.listUnreadRedFlags()).map((a) => a.dedupKey)).toEqual(['redflag.fever:2026-10-23']);
  });
});
