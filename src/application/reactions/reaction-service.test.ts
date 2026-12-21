// Spec 005 ReactionService.logReaction: T5, T6/T7 service parts, T12, T13, T14, T23 service part, T30, 48 h guard,
// meal checks (B5), events only after commit.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MealType } from '../../domain/schemas/meal';
import { buildMealItem } from '../../test/factories/meal';
import { FixedClock } from '../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import type { DomainEvent } from '../events/domain-events';
import { ReactionLinkError, UnknownSymptomError, type ReactionDraft } from './reaction-service';

const NOW = '2026-10-24T19:00:00.000Z'; // 14:00 Chicago
let test: TestServices;
let events: DomainEvent[];
let lunch: string;
let drink: string;

beforeEach(async () => {
  test = await createTestServices({ clock: new FixedClock(NOW, 'America/Chicago') });
  events = [];
  for (const type of ['reaction.saved', 'reaction.deleted', 'reaction.restored'] as const)
    test.events.on(type, (e) => void events.push(e));
  lunch = (await meal('2026-10-24T17:40:00.000Z', 'lunch')).id;
  drink = (await meal('2026-10-24T18:20:00.000Z', 'drink')).id;
});

afterEach(async () => {
  await test.dispose();
});

function meal(eatenAt: string, mealType: MealType) {
  const mealId = crypto.randomUUID();
  return test.repos.meals.put({
    id: mealId,
    eatenAt,
    mealType,
    items: [buildMealItem({ id: crypto.randomUUID() })],
  });
}

function draft(overrides: Partial<ReactionDraft> = {}): ReactionDraft {
  return {
    observedAt: '2026-10-24T18:55:00.000Z',
    mealIds: [lunch],
    notFoodRelated: false,
    symptoms: [{ code: 'lower_gi.bloating', severity: 4 }],
    onsetMinutes: 75,
    ...overrides,
  };
}

const alertCount = () => test.db.alerts.count();

describe('logReaction — links (T5, T6, T7, B5)', () => {
  it('T5: two selected meals → mealIds = both, notFoodRelated = false; localDate derived; one change row', async () => {
    const before = await test.db.changes.count();
    const { reactions, redFlags, showNotice } = await test.services.reactions.logReaction(
      draft({ mealIds: [lunch, drink] }),
    );
    expect(reactions).toHaveLength(1);
    expect(reactions[0]).toMatchObject({
      mealIds: [lunch, drink],
      notFoodRelated: false,
      localDate: '2026-10-24',
      tz: 'America/Chicago',
      symptomCode: 'lower_gi.bloating',
      symptomGroup: 'lower_gi',
      severity: 4,
      onsetMinutes: 75,
      createdAt: NOW,
    });
    expect(reactions[0]?.entryGroupId).toBeUndefined();
    expect(await test.repos.reactions.get(reactions[0]?.id ?? '')).toEqual(reactions[0]);
    expect(redFlags).toEqual([]);
    expect(showNotice).toBe(false);
    expect(await test.db.changes.count()).toBe(before + 1);
  });

  it('T6: Not food-related → mealIds = [], notFoodRelated = true, onset absent', async () => {
    const { reactions } = await test.services.reactions.logReaction(
      draft({ mealIds: [], notFoodRelated: true, onsetMinutes: 75 }),
    );
    expect(reactions[0]).toMatchObject({ mealIds: [], notFoodRelated: true });
    expect(reactions[0]?.onsetMinutes).toBeUndefined();
  });

  it('T7: no link choice is rejected and nothing is saved (no unknown link)', async () => {
    await expect(test.services.reactions.logReaction(draft({ mealIds: [] }))).rejects.toThrow();
    expect(await test.db.reactions.count()).toBe(0);
  });

  it('a deleted or unknown meal is rejected', async () => {
    await test.repos.meals.softDelete(drink);
    await expect(test.services.reactions.logReaction(draft({ mealIds: [drink] }))).rejects.toEqual(
      new ReactionLinkError('meal_not_found', drink),
    );
    const unknown = crypto.randomUUID();
    await expect(test.services.reactions.logReaction(draft({ mealIds: [unknown] }))).rejects.toBeInstanceOf(
      ReactionLinkError,
    );
    expect(await test.db.reactions.count()).toBe(0);
  });

  it('B5: a meal more than 5 min after observedAt → "meal_after_symptom"; 5 min after is accepted', async () => {
    const after = (await meal('2026-10-24T19:00:00.001Z', 'snack')).id;
    await expect(test.services.reactions.logReaction(draft({ mealIds: [after] }))).rejects.toEqual(
      new ReactionLinkError('meal_after_symptom', after),
    );
    const edge = (await meal('2026-10-24T19:00:00.000Z', 'snack')).id;
    const { reactions } = await test.services.reactions.logReaction(
      draft({ mealIds: [edge], onsetMinutes: undefined }),
    );
    expect(reactions[0]?.mealIds).toEqual([edge]);
  });

  it('observedAt more than 5 min in the future is rejected', async () => {
    await expect(
      test.services.reactions.logReaction(draft({ observedAt: '2026-10-24T19:05:00.001Z' })),
    ).rejects.toThrow();
    expect(await test.db.reactions.count()).toBe(0);
  });
});

describe('logReaction — groups and symptoms (T12, T13, T14)', () => {
  it('T12: Bloating + Gas at 4 → two rows sharing fields and one entryGroupId', async () => {
    const { reactions } = await test.services.reactions.logReaction(
      draft({
        symptoms: [
          { code: 'lower_gi.bloating', severity: 4 },
          { code: 'lower_gi.gas', severity: 4 },
        ],
        durationMinutes: 45,
        notes: '  after a walk ',
      }),
    );
    expect(reactions.map((r) => r.symptomCode)).toEqual(['lower_gi.bloating', 'lower_gi.gas']);
    const [a, b] = reactions;
    expect(a?.entryGroupId).toBeDefined();
    expect(b?.entryGroupId).toBe(a?.entryGroupId);
    expect(a?.id).not.toBe(b?.id);
    for (const r of reactions) {
      expect(r).toMatchObject({
        observedAt: '2026-10-24T18:55:00.000Z',
        mealIds: [lunch],
        notFoodRelated: false,
        onsetMinutes: 75,
        durationMinutes: 45,
        notes: 'after a walk',
        severity: 4,
      });
    }
    expect(events).toEqual(reactions.map((r) => ({ type: 'reaction.saved', id: r.id, localDate: '2026-10-24' })));
  });

  it('T13: per-symptom severity is stored per member', async () => {
    const { reactions } = await test.services.reactions.logReaction(
      draft({
        symptoms: [
          { code: 'lower_gi.bloating', severity: 2 },
          { code: 'lower_gi.cramping', severity: 6 },
        ],
      }),
    );
    expect(reactions.map((r) => [r.symptomCode, r.severity])).toEqual([
      ['lower_gi.bloating', 2],
      ['lower_gi.cramping', 6],
    ]);
  });

  it('painLocation is kept only on pain_site members; vomitCount only on vomiting', async () => {
    const { reactions } = await test.services.reactions.logReaction(
      draft({
        symptoms: [
          { code: 'pain_site.abdominal_pain', severity: 3, painLocation: 'lower_left', vomitCount: 2 },
          { code: 'upper_gi.vomiting', severity: 3, vomitCount: 2, painLocation: 'back' },
          { code: 'upper_gi.nausea', severity: 3, vomitCount: 2, painLocation: 'back' },
        ],
      }),
    );
    expect(reactions.map((r) => [r.symptomCode, r.painLocation, r.vomitCount])).toEqual([
      ['pain_site.abdominal_pain', 'lower_left', undefined],
      ['upper_gi.vomiting', undefined, 2],
      ['upper_gi.nausea', undefined, undefined],
    ]);
  });

  it('T14: a new custom symptom is created in the same transaction; code custom:<id>, group lower_gi', async () => {
    const { reactions } = await test.services.reactions.logReaction(
      draft({ symptoms: [{ newCustom: { name: 'Gurgling', group: 'lower_gi' }, severity: 3 }] }),
    );
    const [custom] = await test.repos.customSymptoms.all();
    expect(custom).toMatchObject({ name: 'Gurgling', nameKey: 'gurgling', group: 'lower_gi' });
    expect(reactions[0]).toMatchObject({ symptomCode: `custom:${custom?.id}`, symptomGroup: 'lower_gi' });
    expect(reactions[0]?.createdAt).toBe(custom?.createdAt);
  });

  it('T14: a failing save leaves no custom symptom behind (one transaction)', async () => {
    const after = (await meal('2026-10-24T19:30:00.000Z', 'snack')).id;
    await expect(
      test.services.reactions.logReaction(
        draft({ mealIds: [after], symptoms: [{ newCustom: { name: 'Gurgling', group: 'lower_gi' }, severity: 3 }] }),
      ),
    ).rejects.toBeInstanceOf(ReactionLinkError);
    expect(await test.db.customSymptoms.count()).toBe(0);
    expect(events).toEqual([]);
  });

  it('a new custom name equal to a built-in label selects the built-in (AC15)', async () => {
    const { reactions } = await test.services.reactions.logReaction(
      draft({ symptoms: [{ newCustom: { name: 'bloating', group: 'upper_gi' }, severity: 3 }] }),
    );
    expect(reactions[0]).toMatchObject({ symptomCode: 'lower_gi.bloating', symptomGroup: 'lower_gi' });
    expect(await test.db.customSymptoms.count()).toBe(0);
  });

  it('an existing custom code takes the custom symptom group; unknown/deleted custom codes are rejected', async () => {
    const created = await test.services.customSymptoms.create('Gurgling', 'lower_gi');
    if (created.kind !== 'created') throw new Error(created.kind);
    const { reactions } = await test.services.reactions.logReaction(
      draft({ symptoms: [{ code: created.code, severity: 2 }] }),
    );
    expect(reactions[0]?.symptomGroup).toBe('lower_gi');
    await expect(
      test.services.reactions.logReaction(
        draft({ symptoms: [{ code: `custom:${crypto.randomUUID()}`, severity: 2 }] }),
      ),
    ).rejects.toBeInstanceOf(UnknownSymptomError);
    await expect(
      test.services.reactions.logReaction(draft({ symptoms: [{ code: 'lower_gi.gurgling', severity: 2 }] })),
    ).rejects.toBeInstanceOf(UnknownSymptomError);
  });
});

describe('logReaction — red flags (T23, T30, AC24–AC26, AC31, AC32)', () => {
  it('T23: Fever → red-flag Alert in the same transaction with the AC23 fields; notice shown', async () => {
    const { reactions, redFlags, showNotice } = await test.services.reactions.logReaction(
      draft({ mealIds: [], notFoodRelated: true, symptoms: [{ code: 'systemic.fever', severity: 2 }] }),
    );
    expect(showNotice).toBe(true);
    expect(redFlags).toHaveLength(1);
    expect(redFlags[0]).toMatchObject({
      kind: 'red_flag',
      source: 'static',
      status: 'unread',
      ruleId: 'redflag.fever',
      relatedType: 'reaction',
      relatedId: reactions[0]?.id,
      dedupKey: 'redflag.fever:2026-10-24',
      messageKey: 'redflag.fever.symptom',
      message: 'Noted: fever. Consider mentioning it to your care team.',
    });
    expect(await test.repos.alerts.get(redFlags[0]?.id ?? '')).toEqual(redFlags[0]);
  });

  it('AC32: several rules → one alert each in rule order', async () => {
    const { redFlags } = await test.services.reactions.logReaction(
      draft({
        symptoms: [
          { code: 'upper_gi.vomiting', severity: 6, vomitCount: 3 },
          { code: 'systemic.fever', severity: 5 },
          { code: 'pain_site.incision_pain', severity: 8 },
          { code: 'pain_site.bleeding', severity: 2 },
        ],
      }),
    );
    expect(redFlags.map((a) => a.message)).toEqual([
      'Noted: bleeding. Consider mentioning it to your care team.',
      'Noted: incision pain at 8/10. Consider mentioning it to your care team.',
      'Noted: fever. Consider mentioning it to your care team.',
      'Noted: vomiting 3 times in 24 hours. Consider mentioning it to your care team.',
    ]);
    expect(await alertCount()).toBe(4);
  });

  it('AC24: vomiting sums across entries in the 24 h window (2 then 1 → fires at 3)', async () => {
    const first = await test.services.reactions.logReaction(
      draft({
        observedAt: '2026-10-24T10:00:00.000Z',
        mealIds: [],
        notFoodRelated: true,
        symptoms: [{ code: 'upper_gi.vomiting', severity: 5, vomitCount: 2 }],
      }),
    );
    expect(first.showNotice).toBe(false);
    const second = await test.services.reactions.logReaction(
      draft({ mealIds: [], notFoodRelated: true, symptoms: [{ code: 'upper_gi.vomiting', severity: 5 }] }),
    );
    expect(second.redFlags.map((a) => [a.ruleId, a.messageParams])).toEqual([
      ['redflag.vomiting_repeated', { count: '3' }],
    ]);
  });

  it('AC25: a new custom pain_site symptom at 9 fires severe pain with its name', async () => {
    const { redFlags } = await test.services.reactions.logReaction(
      draft({ symptoms: [{ newCustom: { name: 'Stoma ache', group: 'pain_site' }, severity: 9 }] }),
    );
    expect(redFlags.map((a) => a.message)).toEqual([
      'Noted: Stoma ache at 9/10. Consider mentioning it to your care team.',
    ]);
  });

  it('T30: same rule same day → no new alert; unread → notice again with the existing alert; read → no notice', async () => {
    const bleeding = draft({ symptoms: [{ code: 'pain_site.bleeding', severity: 1 }] });
    const first = await test.services.reactions.logReaction(bleeding);
    const again = await test.services.reactions.logReaction(bleeding);
    expect(await alertCount()).toBe(1);
    expect(again.showNotice).toBe(true);
    expect(again.redFlags).toEqual(first.redFlags);

    await test.services.alerts.markRead(first.redFlags[0]?.id ?? '');
    const third = await test.services.reactions.logReaction(bleeding);
    expect(third).toMatchObject({ redFlags: [], showNotice: false });
    expect(await alertCount()).toBe(1);
  });

  it('T30: another local day → a new alert', async () => {
    await test.services.reactions.logReaction(draft({ symptoms: [{ code: 'pain_site.bleeding', severity: 1 }] }));
    const nextDay = await test.services.reactions.logReaction(
      draft({
        observedAt: '2026-10-23T18:00:00.000Z',
        mealIds: [],
        notFoodRelated: true,
        symptoms: [{ code: 'pain_site.bleeding', severity: 1 }],
      }),
    );
    expect(nextDay.redFlags.map((a) => a.dedupKey)).toEqual(['redflag.bleeding:2026-10-23']);
    expect(await alertCount()).toBe(2);
  });

  it('AC31: an entry observed more than 48 h ago is not evaluated', async () => {
    const old = await test.services.reactions.logReaction(
      draft({
        observedAt: '2026-10-22T18:59:59.999Z',
        mealIds: [],
        notFoodRelated: true,
        symptoms: [{ code: 'pain_site.bleeding', severity: 9 }],
      }),
    );
    expect(old).toMatchObject({ redFlags: [], showNotice: false });
    expect(await alertCount()).toBe(0);
  });
});

describe('logReaction — events (ADR-0010)', () => {
  it('emits reaction.saved only after commit (the row is readable in the handler)', async () => {
    const seen: (string | undefined)[] = [];
    // `on` narrows by exact type; the reaction events share one union member, so take the handler as DomainEvent.
    test.events.on('reaction.saved', async (e: DomainEvent) => {
      const stored = 'id' in e ? await test.repos.reactions.get(e.id) : undefined;
      seen.push(stored?.id);
    });
    const { reactions } = await test.services.reactions.logReaction(draft());
    await vi.waitFor(() => expect(seen).toEqual([reactions[0]?.id]));
  });

  it('emits nothing and writes nothing when the transaction aborts', async () => {
    const before = await test.db.changes.count();
    const put = vi.spyOn(test.repos.alerts, 'put').mockRejectedValueOnce(new Error('disk'));
    await expect(
      test.services.reactions.logReaction(draft({ symptoms: [{ code: 'pain_site.bleeding', severity: 1 }] })),
    ).rejects.toThrow('disk');
    put.mockRestore();
    expect(await test.db.reactions.count()).toBe(0);
    expect(await test.db.changes.count()).toBe(before);
    expect(events).toEqual([]);
  });
});
