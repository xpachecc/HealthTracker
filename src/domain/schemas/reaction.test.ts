import { describe, expect, it } from 'vitest';
import { buildNotFoodRelatedReaction, buildReaction } from '../../test/factories/reaction';
import { PAIN_LOCATION_CODES } from '../reference/symptoms';
import { REACTION_ISSUES, ReactionSchema, reactionSchemaAt } from './reaction';

const mealId = (i: number) => `10000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
const CUSTOM_ID = '6f5e4d3c-2b1a-4098-8776-655443322110';

const linked = buildReaction();

function issues(input: Record<string, unknown>): string[] {
  const result = ReactionSchema.safeParse({ ...linked, ...input });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
}
const ok = (input: Record<string, unknown>) => expect(issues(input)).toEqual([]);
const bad = (input: Record<string, unknown>) => expect(issues(input)).not.toEqual([]);

describe('ReactionSchema (DATA_MODEL §3.7, spec 005 DM-005-1/2/4/6/8, B5)', () => {
  it('factories build a valid reaction in each link state (linked, not food-related)', () => {
    expect(linked.mealIds).toHaveLength(1);
    expect(linked.notFoodRelated).toBe(false);
    const notFood = buildNotFoodRelatedReaction();
    expect(notFood.mealIds).toEqual([]);
    expect(notFood.notFoodRelated).toBe(true);
    expect(notFood.onsetMinutes).toBeUndefined();
  });

  it('is strict and has no linkUnsure field (DM-005-8)', () => {
    bad({ extra: 1 });
    bad({ linkUnsure: false });
    bad({ linkUnsure: true, mealIds: [], notFoodRelated: false });
  });

  it('notFoodRelated is required (DM-005-8)', () => {
    const input: Record<string, unknown> = { ...linked };
    delete input.notFoodRelated;
    expect(ReactionSchema.safeParse(input).success).toBe(false);
  });

  it('rejects mealIds = [] with notFoodRelated = false — no unknown link (T7, AC7)', () => {
    expect(issues({ mealIds: [], notFoodRelated: false })).toEqual([`mealIds:${REACTION_ISSUES.linkRequired}`]);
  });

  it('rejects meals with notFoodRelated = true (T7, DM-005-6)', () => {
    expect(issues({ mealIds: [mealId(1)], notFoodRelated: true })).toEqual([
      `mealIds:${REACTION_ISSUES.notFoodRelatedWithMeals}`,
    ]);
  });

  it('accepts 1–10 distinct meal ids; rejects 11 and duplicates (DM-005-6)', () => {
    ok({ mealIds: [mealId(1), mealId(2)] });
    ok({ mealIds: Array.from({ length: 10 }, (_, i) => mealId(i)) });
    bad({ mealIds: Array.from({ length: 11 }, (_, i) => mealId(i)) });
    expect(issues({ mealIds: [mealId(1), mealId(1)] })).toEqual([`mealIds:${REACTION_ISSUES.mealIdsDuplicate}`]);
    bad({ mealIds: ['not-a-uuid'] });
  });

  it('severity is a required integer 0–10; 0 allowed (B9)', () => {
    ok({ severity: 0 });
    ok({ severity: 10 });
    bad({ severity: 11 });
    bad({ severity: -1 });
    bad({ severity: 4.5 });
    const input: Record<string, unknown> = { ...linked };
    delete input.severity;
    expect(ReactionSchema.safeParse(input).success).toBe(false);
  });

  it('symptomCode is a built-in code or custom:<uuid>; unknown codes rejected', () => {
    ok({ symptomCode: 'pain_site.bleeding', symptomGroup: 'pain_site' });
    ok({ symptomCode: `custom:${CUSTOM_ID}`, symptomGroup: 'lower_gi' });
    bad({ symptomCode: 'lower_gi.gurgling' });
    bad({ symptomCode: 'custom:gurgling' });
    bad({ symptomCode: `custom:${CUSTOM_ID.toUpperCase()}` });
    bad({ symptomGroup: 'pain' });
  });

  it("symptomGroup must match a built-in code's group; a custom code's group is checked by the service", () => {
    expect(issues({ symptomCode: 'systemic.fever', symptomGroup: 'upper_gi' })).toEqual([
      `symptomGroup:${REACTION_ISSUES.symptomGroupMismatch}`,
    ]);
    for (const group of ['upper_gi', 'lower_gi', 'pain_site', 'systemic'] as const) {
      ok({ symptomCode: `custom:${CUSTOM_ID}`, symptomGroup: group });
    }
  });

  it('painLocation is allowed only on pain_site.* codes, incl. bleeding (T22, AC22, DM-005-4)', () => {
    for (const code of ['pain_site.abdominal_pain', 'pain_site.incision_pain', 'pain_site.bleeding'] as const) {
      ok({ symptomCode: code, symptomGroup: 'pain_site', painLocation: 'lower_left' });
    }
    for (const location of PAIN_LOCATION_CODES) {
      ok({ symptomCode: 'pain_site.abdominal_pain', symptomGroup: 'pain_site', painLocation: location });
    }
    expect(issues({ painLocation: 'lower_left' })).toEqual([`painLocation:${REACTION_ISSUES.painLocationNotAllowed}`]);
    bad({ symptomCode: `custom:${CUSTOM_ID}`, symptomGroup: 'pain_site', painLocation: 'back' });
    bad({ symptomCode: 'pain_site.abdominal_pain', symptomGroup: 'pain_site', painLocation: 'center' });
  });

  it('vomitCount 1–50 only on upper_gi.vomiting (T22, AC22, DM-005-2)', () => {
    const vomiting = { symptomCode: 'upper_gi.vomiting', symptomGroup: 'upper_gi' } as const;
    ok({ ...vomiting });
    ok({ ...vomiting, vomitCount: 1 });
    ok({ ...vomiting, vomitCount: 50 });
    bad({ ...vomiting, vomitCount: 0 });
    bad({ ...vomiting, vomitCount: 51 });
    bad({ ...vomiting, vomitCount: 2.5 });
    expect(issues({ vomitCount: 2 })).toEqual([`vomitCount:${REACTION_ISSUES.vomitCountNotAllowed}`]);
    bad({ symptomCode: 'upper_gi.nausea', symptomGroup: 'upper_gi', vomitCount: 1 });
  });

  it('entryGroupId is an optional UUID (DM-005-1)', () => {
    ok({ entryGroupId: '0f8fad5b-d9cb-469f-a165-70867728950e' });
    bad({ entryGroupId: 'group-1' });
  });

  it('onsetMinutes and durationMinutes are integers 0–10,080; notes ≤ 2,000', () => {
    ok({ onsetMinutes: 0, durationMinutes: 0 });
    ok({ onsetMinutes: 10_080, durationMinutes: 10_080 });
    bad({ onsetMinutes: 10_081 });
    bad({ durationMinutes: -1 });
    bad({ durationMinutes: 15.5 });
    ok({ notes: 'x'.repeat(2000) });
    bad({ notes: 'x'.repeat(2001) });
    bad({ notes: '   ' });
  });

  it('requires a valid observedAt instant and localDate', () => {
    bad({ observedAt: '2026-10-24T18:55:00Z' });
    bad({ localDate: '2026-02-30' });
  });
});

describe('reactionSchemaAt(now) — observedAt ≤ now + 5 min (B5)', () => {
  const now = new Date('2026-10-24T18:55:00.000Z');

  it('accepts up to 5 minutes in the future and any past instant', () => {
    expect(reactionSchemaAt(now).safeParse({ ...linked, observedAt: '2026-10-24T19:00:00.000Z' }).success).toBe(true);
    expect(reactionSchemaAt(now).safeParse({ ...linked, observedAt: '2020-01-01T00:00:00.000Z' }).success).toBe(true);
  });

  it('rejects more than 5 minutes in the future', () => {
    const result = reactionSchemaAt(now).safeParse({ ...linked, observedAt: '2026-10-24T19:00:00.001Z' });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.error.issues.map((i) => i.message)).toEqual([REACTION_ISSUES.observedAtInFuture]);
  });

  it('keeps the cross-field rules', () => {
    expect(reactionSchemaAt(now).safeParse({ ...linked, mealIds: [], notFoodRelated: false }).success).toBe(false);
    expect(reactionSchemaAt(now).safeParse({ ...linked, vomitCount: 2 }).success).toBe(false);
  });
});
