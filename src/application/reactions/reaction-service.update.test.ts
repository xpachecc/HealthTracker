// Spec 005 ReactionService.updateGroup / delete / restore: T34 (AC34), T35 (AC35), T36 (AC36); removed symptom takes
// its alerts with it (user decision 2026-10-26).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildMealItem } from '../../test/factories/meal';
import { FixedClock } from '../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import type { DomainEvent } from '../events/domain-events';
import type { ReactionDraft } from './reaction-service';

const NOW = '2026-10-24T19:00:00.000Z';
let test: TestServices;
let events: DomainEvent[];
let lunch: string;

beforeEach(async () => {
  test = await createTestServices({ clock: new FixedClock(NOW, 'America/Chicago') });
  events = [];
  for (const type of ['reaction.saved', 'reaction.deleted', 'reaction.restored'] as const)
    test.events.on(type, (e) => void events.push(e));
  lunch = (
    await test.repos.meals.put({
      id: crypto.randomUUID(),
      eatenAt: '2026-10-24T17:40:00.000Z',
      mealType: 'lunch',
      items: [buildMealItem({ id: crypto.randomUUID() })],
    })
  ).id;
});

afterEach(async () => {
  await test.dispose();
});

function draft(overrides: Partial<ReactionDraft> = {}): ReactionDraft {
  return {
    observedAt: '2026-10-24T18:55:00.000Z',
    mealIds: [lunch],
    notFoodRelated: false,
    symptoms: [
      { code: 'lower_gi.bloating', severity: 4 },
      { code: 'lower_gi.gas', severity: 4 },
    ],
    onsetMinutes: 75,
    ...overrides,
  };
}

const liveCodes = async () => (await test.repos.reactions.all()).map((r) => r.symptomCode).sort();

describe('updateGroup (T34, AC34)', () => {
  it('shared field changes apply to every live member; ids and group id are kept', async () => {
    const { reactions } = await test.services.reactions.logReaction(draft());
    test.clock.advance(60_000);
    events.length = 0;
    const { reactions: updated } = await test.services.reactions.updateGroup(
      reactions[1]?.id ?? '',
      draft({
        notes: 'edited',
        durationMinutes: 120,
        symptoms: [
          { code: 'lower_gi.bloating', severity: 6 },
          { code: 'lower_gi.gas', severity: 4 },
        ],
      }),
    );
    expect(updated.map((r) => r.id)).toEqual(reactions.map((r) => r.id));
    for (const r of updated) {
      expect(r).toMatchObject({ notes: 'edited', durationMinutes: 120, entryGroupId: reactions[0]?.entryGroupId });
      expect(r.createdAt).toBe(NOW);
      expect(r.updatedAt).toBe('2026-10-24T19:01:00.000Z');
    }
    expect(updated.map((r) => r.severity)).toEqual([6, 4]);
    expect(events.map((e) => e.type)).toEqual(['reaction.saved', 'reaction.saved']);
  });

  it('adding a symptom creates a member with the same entryGroupId', async () => {
    const { reactions } = await test.services.reactions.logReaction(draft());
    const { reactions: updated } = await test.services.reactions.updateGroup(
      reactions[0]?.id ?? '',
      draft({ symptoms: [...draft().symptoms, { code: 'lower_gi.cramping', severity: 5 }] }),
    );
    expect(updated).toHaveLength(3);
    expect(new Set(updated.map((r) => r.entryGroupId))).toEqual(new Set([reactions[0]?.entryGroupId]));
    expect(await liveCodes()).toEqual(['lower_gi.bloating', 'lower_gi.cramping', 'lower_gi.gas']);
  });

  it('a single entry that gains a symptom gets a group id on both members', async () => {
    const { reactions } = await test.services.reactions.logReaction(
      draft({ symptoms: [{ code: 'lower_gi.bloating', severity: 4 }] }),
    );
    expect(reactions[0]?.entryGroupId).toBeUndefined();
    const { reactions: updated } = await test.services.reactions.updateGroup(reactions[0]?.id ?? '', draft());
    expect(updated[0]?.id).toBe(reactions[0]?.id);
    expect(updated[0]?.entryGroupId).toBeDefined();
    expect(updated[1]?.entryGroupId).toBe(updated[0]?.entryGroupId);
  });

  it('removing a symptom soft-deletes that member (and emits reaction.deleted for it)', async () => {
    const { reactions } = await test.services.reactions.logReaction(draft());
    events.length = 0;
    await test.services.reactions.updateGroup(
      reactions[0]?.id ?? '',
      draft({ symptoms: [{ code: 'lower_gi.bloating', severity: 4 }] }),
    );
    expect(await liveCodes()).toEqual(['lower_gi.bloating']);
    expect((await test.repos.reactions.get(reactions[1]?.id ?? '', { includeDeleted: true }))?.deletedAt).toBe(NOW);
    expect(events.map((e) => e.type)).toEqual(['reaction.deleted', 'reaction.saved']);
  });

  it('changing observedAt moves every member and recomputes localDate', async () => {
    const { reactions } = await test.services.reactions.logReaction(draft());
    const { reactions: updated } = await test.services.reactions.updateGroup(
      reactions[0]?.id ?? '',
      draft({ observedAt: '2026-10-24T04:30:00.000Z', mealIds: [], notFoodRelated: true }),
    );
    for (const r of updated) {
      expect(r).toMatchObject({ observedAt: '2026-10-24T04:30:00.000Z', localDate: '2026-10-23', mealIds: [] });
      expect(r.onsetMinutes).toBeUndefined();
    }
    expect(
      (await test.repos.reactions.listGroup(updated[0]?.entryGroupId ?? '', '2026-10-24T04:30:00.000Z')).length,
    ).toBe(2);
  });

  it('an invalid edit writes nothing', async () => {
    const { reactions } = await test.services.reactions.logReaction(draft());
    const before = await test.db.changes.count();
    await expect(test.services.reactions.updateGroup(reactions[0]?.id ?? '', draft({ mealIds: [] }))).rejects.toThrow();
    expect(await test.db.changes.count()).toBe(before);
    expect(await liveCodes()).toEqual(['lower_gi.bloating', 'lower_gi.gas']);
  });
});

describe('updateGroup red flags (T35, AC35; user decision 2026-10-26)', () => {
  it('a rule that newly holds creates the alert and shows the notice', async () => {
    const { reactions } = await test.services.reactions.logReaction(
      draft({ symptoms: [{ code: 'pain_site.abdominal_pain', severity: 6 }] }),
    );
    const { redFlags, showNotice } = await test.services.reactions.updateGroup(
      reactions[0]?.id ?? '',
      draft({ symptoms: [{ code: 'pain_site.abdominal_pain', severity: 8 }] }),
    );
    expect(showNotice).toBe(true);
    expect(redFlags.map((a) => [a.ruleId, a.relatedId, a.message])).toEqual([
      ['redflag.severe_pain', reactions[0]?.id, 'Noted: belly pain at 8/10. Consider mentioning it to your care team.'],
    ]);
  });

  it('a rule that no longer holds for a symptom that stays keeps the alert unchanged', async () => {
    const { reactions, redFlags } = await test.services.reactions.logReaction(
      draft({ symptoms: [{ code: 'pain_site.abdominal_pain', severity: 9 }] }),
    );
    const before = await test.repos.alerts.get(redFlags[0]?.id ?? '');
    const result = await test.services.reactions.updateGroup(
      reactions[0]?.id ?? '',
      draft({ symptoms: [{ code: 'pain_site.abdominal_pain', severity: 3 }] }),
    );
    expect(result).toMatchObject({ redFlags: [], showNotice: false });
    expect(await test.repos.alerts.get(redFlags[0]?.id ?? '')).toEqual(before);
  });

  it('a newly holding rule on a backfilled entry (> 48 h) creates nothing', async () => {
    const old = { observedAt: '2026-10-21T18:00:00.000Z', mealIds: [], notFoodRelated: true };
    const { reactions } = await test.services.reactions.logReaction(
      draft({ ...old, symptoms: [{ code: 'lower_gi.gas', severity: 3 }] }),
    );
    const result = await test.services.reactions.updateGroup(
      reactions[0]?.id ?? '',
      draft({ ...old, symptoms: [{ code: 'pain_site.bleeding', severity: 3 }] }),
    );
    expect(result.showNotice).toBe(false);
    expect(await test.db.alerts.count()).toBe(0);
  });

  it('removing a symptom soft-deletes its alert with the same deletedAt', async () => {
    const { reactions, redFlags } = await test.services.reactions.logReaction(
      draft({
        symptoms: [
          { code: 'pain_site.bleeding', severity: 2 },
          { code: 'lower_gi.gas', severity: 2 },
        ],
      }),
    );
    test.clock.advance(30_000);
    await test.services.reactions.updateGroup(
      reactions[0]?.id ?? '',
      draft({ symptoms: [{ code: 'lower_gi.gas', severity: 2 }] }),
    );
    const deletedAt = '2026-10-24T19:00:30.000Z';
    expect((await test.repos.reactions.get(reactions[0]?.id ?? '', { includeDeleted: true }))?.deletedAt).toBe(
      deletedAt,
    );
    expect((await test.repos.alerts.get(redFlags[0]?.id ?? '', { includeDeleted: true }))?.deletedAt).toBe(deletedAt);
    expect(await test.repos.alerts.listUnread()).toEqual([]);
  });
});

describe('delete / restore (T36, AC36)', () => {
  it('deletes the group and its alerts with one deletedAt in one transaction; restore brings both back', async () => {
    const { reactions, redFlags } = await test.services.reactions.logReaction(
      draft({
        symptoms: [
          { code: 'pain_site.bleeding', severity: 2 },
          { code: 'systemic.fever', severity: 2 },
        ],
      }),
    );
    expect(redFlags).toHaveLength(2);
    events.length = 0;
    test.clock.advance(5_000);
    const changesBefore = await test.db.changes.count();
    expect((await test.services.reactions.delete(reactions[1]?.id ?? '')).sort()).toEqual(
      reactions.map((r) => r.id).sort(),
    );
    const deletedAt = '2026-10-24T19:00:05.000Z';
    for (const r of reactions)
      expect((await test.repos.reactions.get(r.id, { includeDeleted: true }))?.deletedAt).toBe(deletedAt);
    for (const a of redFlags)
      expect((await test.repos.alerts.get(a.id, { includeDeleted: true }))?.deletedAt).toBe(deletedAt);
    const changes = (await test.db.changes.toArray()).slice(changesBefore);
    expect(changes.map((c) => [c.entity, c.op]).sort()).toEqual([
      ['alerts', 'delete'],
      ['alerts', 'delete'],
      ['reactions', 'delete'],
      ['reactions', 'delete'],
    ]);
    expect(events.map((e) => e.type)).toEqual(['reaction.deleted', 'reaction.deleted']);

    test.clock.advance(5_000);
    const restoreBefore = await test.db.changes.count();
    await test.services.reactions.restore(reactions[0]?.id ?? '');
    expect((await test.repos.reactions.all()).map((r) => r.id).sort()).toEqual(reactions.map((r) => r.id).sort());
    expect((await test.repos.alerts.listUnread()).map((a) => a.id).sort()).toEqual(redFlags.map((a) => a.id).sort());
    const restoreChanges = (await test.db.changes.toArray()).slice(restoreBefore);
    expect(restoreChanges.map((c) => [c.entity, c.op]).sort()).toEqual([
      ['alerts', 'restore'],
      ['alerts', 'restore'],
      ['reactions', 'restore'],
      ['reactions', 'restore'],
    ]);
    expect(events.slice(2).map((e) => e.type)).toEqual(['reaction.restored', 'reaction.restored']);
  });

  it('restore leaves members removed by an earlier edit (and their alerts) deleted', async () => {
    const { reactions, redFlags } = await test.services.reactions.logReaction(
      draft({
        symptoms: [
          { code: 'pain_site.bleeding', severity: 2 },
          { code: 'lower_gi.gas', severity: 2 },
        ],
      }),
    );
    test.clock.advance(1_000);
    await test.services.reactions.updateGroup(
      reactions[1]?.id ?? '',
      draft({ symptoms: [{ code: 'lower_gi.gas', severity: 2 }] }),
    );
    test.clock.advance(1_000);
    await test.services.reactions.delete(reactions[1]?.id ?? '');
    test.clock.advance(1_000);
    await test.services.reactions.restore(reactions[1]?.id ?? '');
    expect(await liveCodes()).toEqual(['lower_gi.gas']);
    expect(await test.repos.alerts.get(redFlags[0]?.id ?? '')).toBeUndefined();
  });

  it('restore of a live entry is a no-op without events; delete of a deleted/unknown entry throws', async () => {
    const { reactions } = await test.services.reactions.logReaction(draft());
    events.length = 0;
    await test.services.reactions.restore(reactions[0]?.id ?? '');
    expect(events).toEqual([]);
    await test.services.reactions.delete(reactions[0]?.id ?? '');
    await expect(test.services.reactions.delete(reactions[0]?.id ?? '')).rejects.toThrow();
    await expect(test.services.reactions.restore(crypto.randomUUID())).rejects.toThrow();
  });
});

describe('links to meals deleted after the save (DATA_MODEL §5 inv. 3: links are not rewritten)', () => {
  it('an edit keeps the link to a meal deleted since; a deleted meal cannot be newly linked', async () => {
    const { reactions } = await test.services.reactions.logReaction(
      draft({ symptoms: [{ code: 'lower_gi.gas', severity: 2 }] }),
    );
    await test.repos.meals.softDelete(lunch);
    const { reactions: updated } = await test.services.reactions.updateGroup(
      reactions[0]?.id ?? '',
      draft({ symptoms: [{ code: 'lower_gi.gas', severity: 5 }] }),
    );
    expect(updated[0]).toMatchObject({ mealIds: [lunch], severity: 5 });

    const other = await test.repos.meals.put({
      id: crypto.randomUUID(),
      eatenAt: '2026-10-24T16:00:00.000Z',
      mealType: 'snack',
      items: [buildMealItem({ id: crypto.randomUUID() })],
    });
    await test.repos.meals.softDelete(other.id);
    await expect(
      test.services.reactions.updateGroup(
        reactions[0]?.id ?? '',
        draft({ mealIds: [lunch, other.id], symptoms: [{ code: 'lower_gi.gas', severity: 5 }] }),
      ),
    ).rejects.toThrow('meal_not_found');
  });
});

describe('red-flag alert re-homing (user decision 2026-10-26)', () => {
  const at = (time: string) => `2026-10-24T${time}:00.000Z`;
  const fever = (observedAt: string) =>
    test.services.reactions.logReaction(
      draft({ observedAt, mealIds: [], notFoodRelated: true, symptoms: [{ code: 'systemic.fever', severity: 3 }] }),
    );
  const liveFlags = async () => (await test.repos.alerts.all()).filter((a) => a.kind === 'red_flag');

  it('deleting the entry that carries the alert moves it to another qualifying entry that day, keeping its status', async () => {
    const first = await fever(at('15:00'));
    const second = await fever(at('18:00'));
    expect(second.redFlags.map((a) => a.id)).toEqual(first.redFlags.map((a) => a.id));
    await test.services.alerts.markRead(first.redFlags[0]?.id ?? '');

    await test.services.reactions.delete(first.reactions[0]?.id ?? '');
    const flags = await liveFlags();
    expect(flags).toHaveLength(1);
    expect(flags[0]).toMatchObject({
      id: first.redFlags[0]?.id,
      relatedId: second.reactions[0]?.id,
      status: 'read',
      dedupKey: 'redflag.fever:2026-10-24',
    });

    // Undo of the delete leaves one alert for the rule/day.
    await test.services.reactions.restore(first.reactions[0]?.id ?? '');
    expect(await liveFlags()).toHaveLength(1);

    // With no other qualifying entry left, the alert goes with the entry.
    await test.services.reactions.delete(second.reactions[0]?.id ?? '');
    await test.services.reactions.delete(first.reactions[0]?.id ?? '');
    expect(await liveFlags()).toHaveLength(0);
  });

  it('Undo never restores a second alert for a rule/day that already has a live one', async () => {
    const first = await fever(at('15:00'));
    await test.services.reactions.delete(first.reactions[0]?.id ?? '');
    const again = await fever(at('18:00'));
    expect(again.redFlags).toHaveLength(1);
    await test.services.reactions.restore(first.reactions[0]?.id ?? '');
    const flags = await liveFlags();
    expect(flags.map((a) => a.id)).toEqual([again.redFlags[0]?.id]);
    expect((await test.repos.reactions.all()).map((r) => r.id).sort()).toEqual(
      [first.reactions[0]?.id, again.reactions[0]?.id].sort(),
    );
  });

  it('a group edit that removes the symptom moves its alert to another qualifying entry that day', async () => {
    const group = await test.services.reactions.logReaction(
      draft({
        observedAt: at('15:00'),
        mealIds: [],
        notFoodRelated: true,
        symptoms: [
          { code: 'pain_site.bleeding', severity: 2 },
          { code: 'lower_gi.gas', severity: 2 },
        ],
      }),
    );
    const later = await test.services.reactions.logReaction(
      draft({
        observedAt: at('18:00'),
        mealIds: [],
        notFoodRelated: true,
        symptoms: [{ code: 'pain_site.bleeding', severity: 1 }],
      }),
    );
    await test.services.reactions.updateGroup(
      group.reactions[1]?.id ?? '',
      draft({
        observedAt: at('15:00'),
        mealIds: [],
        notFoodRelated: true,
        symptoms: [{ code: 'lower_gi.gas', severity: 2 }],
      }),
    );
    const flags = await liveFlags();
    expect(flags.map((a) => [a.id, a.relatedId])).toEqual([[group.redFlags[0]?.id, later.reactions[0]?.id]]);
  });

  it('an edit so the entry no longer qualifies moves the alert when another entry still qualifies, else keeps it', async () => {
    const pain = (observedAt: string, severity: number) =>
      test.services.reactions.logReaction(
        draft({
          observedAt,
          mealIds: [],
          notFoodRelated: true,
          symptoms: [{ code: 'pain_site.abdominal_pain', severity }],
        }),
      );
    const first = await pain(at('15:00'), 9);
    const second = await pain(at('18:00'), 8);
    await test.services.reactions.updateGroup(
      first.reactions[0]?.id ?? '',
      draft({
        observedAt: at('15:00'),
        mealIds: [],
        notFoodRelated: true,
        symptoms: [{ code: 'pain_site.abdominal_pain', severity: 3 }],
      }),
    );
    expect((await liveFlags()).map((a) => a.relatedId)).toEqual([second.reactions[0]?.id]);

    // Now no other entry qualifies: the alert stays where it is (record of what was shown, AC35).
    await test.services.reactions.updateGroup(
      second.reactions[0]?.id ?? '',
      draft({
        observedAt: at('18:00'),
        mealIds: [],
        notFoodRelated: true,
        symptoms: [{ code: 'pain_site.abdominal_pain', severity: 2 }],
      }),
    );
    expect((await liveFlags()).map((a) => a.relatedId)).toEqual([second.reactions[0]?.id]);
  });
});
