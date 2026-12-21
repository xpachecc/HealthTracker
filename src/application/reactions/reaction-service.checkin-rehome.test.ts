// Spec 006 C5 (user decision 2026-10-27; spec 005 B6 re-homing, reverse direction): a red-flag Alert of a Fever
// reaction moves to a qualifying same-day check-in when the reaction leaves its day or stops qualifying.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FixedClock } from '../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import type { ReactionDraft } from './reaction-service';

const NOW = '2026-10-25T01:30:00.000Z'; // 2026-10-24 20:30 Chicago
const D = '2026-10-24';
let test: TestServices;

beforeEach(async () => {
  test = await createTestServices({ clock: new FixedClock(NOW, 'America/Chicago') });
});

afterEach(async () => {
  await test.dispose();
});

const fever: ReactionDraft = {
  observedAt: '2026-10-24T18:00:00.000Z',
  mealIds: [],
  notFoodRelated: true,
  symptoms: [{ code: 'systemic.fever', severity: 5 }],
};
const liveRedFlags = async () => (await test.repos.alerts.all()).filter((a) => a.kind === 'red_flag');

async function feverReactionThenHotCheckIn() {
  const { reactions, redFlags } = await test.services.reactions.logReaction(fever);
  const alert = redFlags[0];
  if (alert === undefined) throw new Error('expected a fever alert');
  await test.services.alerts.markRead(alert.id);
  const row = await test.services.dailyHealth.patch(D, { temperature: { value: 38.3, unit: 'c' } });
  await test.services.dailyHealth.finish(D); // shared dedupKey: no second Alert
  const stored = await test.repos.alerts.get(alert.id);
  if (stored === undefined) throw new Error('expected the stored alert');
  return { reactionId: reactions[0]?.id ?? '', alert: stored, rowId: row?.id ?? '' };
}

describe('reaction → check-in re-homing (C5)', () => {
  it('deleting the Fever reaction moves its Alert to the same-day check-in with 38.3 °C', async () => {
    const { reactionId, alert, rowId } = await feverReactionThenHotCheckIn();
    expect(await liveRedFlags()).toHaveLength(1);
    await test.services.reactions.delete(reactionId);
    expect(await test.repos.alerts.get(alert.id)).toMatchObject({
      relatedType: 'daily_health',
      relatedId: rowId,
      dedupKey: `redflag.fever:${D}`,
      status: 'read',
      readAt: alert.readAt,
      message: alert.message,
    });
    expect(await liveRedFlags()).toHaveLength(1);
  });

  it('Undo of the delete does not create a second live Alert', async () => {
    const { reactionId, alert } = await feverReactionThenHotCheckIn();
    await test.services.reactions.delete(reactionId);
    await test.services.reactions.restore(reactionId);
    expect(await liveRedFlags()).toHaveLength(1);
    expect((await test.repos.alerts.get(alert.id))?.relatedType).toBe('daily_health');
  });

  it('an edit that removes the fever symptom moves the Alert to the qualifying check-in', async () => {
    const { reactionId, alert, rowId } = await feverReactionThenHotCheckIn();
    await test.services.reactions.updateGroup(reactionId, {
      ...fever,
      symptoms: [{ code: 'systemic.fatigue', severity: 3 }],
    });
    expect(await test.repos.alerts.get(alert.id)).toMatchObject({ relatedType: 'daily_health', relatedId: rowId });
  });

  it('a check-in below the threshold is not a candidate: the Alert is soft-deleted with the reaction', async () => {
    const { reactions, redFlags } = await test.services.reactions.logReaction(fever);
    await test.services.dailyHealth.patch(D, { temperature: { value: 37.9, unit: 'c' } });
    await test.services.reactions.delete(reactions[0]?.id ?? '');
    expect(await test.repos.alerts.get(redFlags[0]?.id ?? '')).toBeUndefined();
    expect(await liveRedFlags()).toHaveLength(0);
  });

  it('a check-in of another day is not a candidate', async () => {
    const { reactions, redFlags } = await test.services.reactions.logReaction(fever);
    await test.services.dailyHealth.patch('2026-10-23', { temperature: { value: 39, unit: 'c' } });
    await test.services.reactions.delete(reactions[0]?.id ?? '');
    expect(await test.repos.alerts.get(redFlags[0]?.id ?? '')).toBeUndefined();
  });
});
