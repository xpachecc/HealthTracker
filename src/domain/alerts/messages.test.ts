// Spec 004 §B8/§B9 wording (AC16, AC19, AC22, AC23) and the copy rules (UX §9).
import { describe, expect, it } from 'vitest';
import { normalizeName } from '../foods/normalize';
import { matchConstraints } from './constraint-match';
import {
  ALERT_MESSAGE_KEYS,
  toStoredMessage,
  INLINE_SUFFIX,
  constraintMessageParams,
  joinConstraintNames,
  renderAlertMessage,
  renderRedFlagMessage,
} from './messages';
import { RedFlagRules, redFlagAlertFields } from './red-flag-provider';
import { RED_FLAG_MESSAGE_KEYS, type RedFlagMessageKey } from './red-flag-rules';
import { AlertSchema } from '../schemas/alert';
import { rulesStageCheck } from './stage-rules';

describe('stage messages', () => {
  it('AC16 exact inline and stored text', () => {
    const result = rulesStageCheck({
      food: { name: 'Apple, raw with skin', earliestStage: 'regular' },
      preparation: 'raw',
      stage: 'full_liquid',
    });
    if (result.outcome !== 'not_typical') throw new Error('expected not_typical');
    expect(renderAlertMessage(result.messageKey, result.params, { inline: true })).toBe(
      "Not typical for the Full liquid stage. Apple, raw with skin is usually introduced at Regular. You can still save — it's kept as a note.",
    );
    expect(renderAlertMessage(result.messageKey, result.params)).toBe(
      'Not typical for the Full liquid stage. Apple, raw with skin is usually introduced at Regular.',
    );
  });

  it('AC19 exact NPO text', () => {
    expect(renderAlertMessage('stage.npo', {}, { inline: true })).toBe(
      "Not typical for the NPO (nothing by mouth) stage. You can still save — it's kept as a note.",
    );
    expect(renderAlertMessage('stage.npo', {})).toBe('Not typical for the NPO (nothing by mouth) stage.');
  });

  it('throws on a missing param', () => {
    expect(() => renderAlertMessage('stage.not_typical', { stageName: 'Soft foods' })).toThrow(RangeError);
  });
});

describe('constraint messages', () => {
  it('AC22: intolerance "Lactose" stored as the code "lactose" → "You listed lactose as an intolerance."', () => {
    const matches = matchConstraints(
      { nameKey: 'milk', tags: ['dairy', 'lactose'] },
      { allergies: [], intolerances: ['lactose'], preferences: [] },
    );
    const params = constraintMessageParams(matches);
    expect(params.constraints).toBe('lactose');
    expect(renderAlertMessage('constraint.match', params)).toBe('You listed lactose as an intolerance.');
    expect(renderAlertMessage('constraint.match', params, { inline: true })).toBe(
      `You listed lactose as an intolerance.${INLINE_SUFFIX}`,
    );
  });

  it('AC23 sentences: preference and allergy', () => {
    const vegetarian = constraintMessageParams(
      matchConstraints(
        { nameKey: 'chicken pureed', tags: ['poultry'] },
        { allergies: [], intolerances: [], preferences: ['vegetarian'] },
      ),
    );
    expect(renderAlertMessage('constraint.match', vegetarian)).toBe('You listed vegetarian as a preference.');
    const peanuts = constraintMessageParams(
      matchConstraints(
        { nameKey: normalizeName('Peanut butter toast'), tags: [] },
        { allergies: ['peanuts'], intolerances: [], preferences: [] },
      ),
    );
    expect(renderAlertMessage('constraint.match', peanuts)).toBe('You listed peanuts as an allergy.');
  });

  it('one sentence per list, original casing, at most 3 named then "and others"', () => {
    const params = constraintMessageParams([
      { list: 'allergies', constraints: ['Dairy'] },
      { list: 'intolerances', constraints: ['Sugar', 'LACTOSE', 'Sweet', 'Milk'] },
      { list: 'preferences', constraints: ['Vegan', 'Vegetarian'] },
    ]);
    expect(params).toEqual({
      constraints: 'Dairy, Sugar, LACTOSE, Sweet, Milk, Vegan, Vegetarian',
      allergies: 'Dairy',
      intolerances: 'Sugar, LACTOSE, Sweet and others',
      preferences: 'Vegan and Vegetarian',
    });
    expect(renderAlertMessage('constraint.match', params)).toBe(
      'You listed Dairy as an allergy. You listed Sugar, LACTOSE, Sweet and others as an intolerance. You listed Vegan and Vegetarian as a preference.',
    );
  });

  it('joinConstraintNames', () => {
    expect(joinConstraintNames(['a'])).toBe('a');
    expect(joinConstraintNames(['a', 'b'])).toBe('a and b');
    expect(joinConstraintNames(['a', 'b', 'c'])).toBe('a, b and c');
    expect(joinConstraintNames(['a', 'b', 'c', 'd'])).toBe('a, b, c and others');
  });

  it('throws when no list param is present', () => {
    expect(() => renderAlertMessage('constraint.match', { constraints: 'x' })).toThrow(RangeError);
  });
});

describe('copy rules (UX §9, spec 004 §Safety)', () => {
  const BANNED = /\b(should|safe|unsafe|avoid)\b/i;

  it('no rendered message contains should / safe / unsafe / avoid, inline or stored', () => {
    const samples: [(typeof ALERT_MESSAGE_KEYS)[number], Record<string, string>][] = [
      ['stage.not_typical', { stageName: 'Soft foods', foodName: 'Popcorn', earliestStageName: 'Regular' }],
      ['stage.npo', {}],
      ['constraint.match', { constraints: 'x', allergies: 'peanuts', intolerances: 'lactose', preferences: 'vegan' }],
    ];
    expect(samples.map(([key]) => key)).toEqual([...ALERT_MESSAGE_KEYS]);
    for (const [key, params] of samples) {
      for (const inline of [false, true]) expect(renderAlertMessage(key, params, { inline })).not.toMatch(BANNED);
    }
  });

  it('stored messages stay within 600 chars for a long food name and two full constraint lists', () => {
    const long = 'x'.repeat(120);
    expect(
      renderAlertMessage('stage.not_typical', {
        stageName: 'Clear liquid',
        foodName: long,
        earliestStageName: 'Low-residue',
      }).length,
    ).toBeLessThanOrEqual(600);
    const sixty = 'y'.repeat(60);
    const full = (lists: readonly ('allergies' | 'intolerances' | 'preferences')[]) =>
      renderAlertMessage(
        'constraint.match',
        constraintMessageParams(lists.map((list) => ({ list, constraints: [sixty, sixty, sixty, sixty] }))),
      );
    expect(full(['allergies', 'intolerances']).length).toBeLessThanOrEqual(600);
    // Documented edge (open question for 004-C5): three full lists of 60-char entries render 671 chars, above the
    // 600-char Alert.message limit.
    expect(full(['allergies', 'intolerances', 'preferences']).length).toBe(671);
  });
});

describe('toStoredMessage (user decision 2026-10-25, Q-004-9)', () => {
  it('keeps text up to 600 chars and trims longer text to ≤ 600 ending in "…"', () => {
    expect(toStoredMessage('x'.repeat(600))).toBe('x'.repeat(600));
    const trimmed = toStoredMessage('y'.repeat(671));
    expect(trimmed).toHaveLength(600);
    expect(trimmed.endsWith('…')).toBe(true);
    expect(toStoredMessage(`${'a'.repeat(598)} b and more`)).toBe(`${'a'.repeat(598)}…`);
  });
});

describe('red-flag messages (spec 005 B7, AC27, AC33) — exact wording', () => {
  it('renders each template exactly as written', () => {
    expect(renderRedFlagMessage('redflag.bleeding', {})).toBe(
      'Noted: bleeding. Consider mentioning it to your care team.',
    );
    expect(renderRedFlagMessage('redflag.severe_pain', { symptom: 'belly pain', severity: '8' })).toBe(
      'Noted: belly pain at 8/10. Consider mentioning it to your care team.',
    );
    expect(renderRedFlagMessage('redflag.fever.symptom', {})).toBe(
      'Noted: fever. Consider mentioning it to your care team.',
    );
    expect(renderRedFlagMessage('redflag.vomiting_repeated', { count: '3' })).toBe(
      'Noted: vomiting 3 times in 24 hours. Consider mentioning it to your care team.',
    );
  });

  it('spec 006 B5 check-in templates and the 005 B7 temperature variant, exactly as written', () => {
    expect(renderRedFlagMessage('redflag.fever.temperature', { value: '38.3', unit: 'c' })).toBe(
      'Noted: temperature 38.3 °C. Consider mentioning it to your care team.',
    );
    expect(renderRedFlagMessage('redflag.fever.temperature', { value: '101.0', unit: 'f' })).toBe(
      'Noted: temperature 101.0 °F. Consider mentioning it to your care team.',
    );
    expect(renderRedFlagMessage('redflag.severe_pain.checkin', { severity: '8' })).toBe(
      'Noted: pain at 8/10. Consider mentioning it to your care team.',
    );
    expect(renderRedFlagMessage('redflag.no_bm_gas', { days: '3' })).toBe(
      'Noted: no bowel movement or gas for 3 days. Consider mentioning it to your care team.',
    );
    expect(renderRedFlagMessage('redflag.no_output_gas', { days: '1' })).toBe(
      'Noted: no ostomy output or gas today. Consider mentioning it to your care team.',
    );
    expect(() => renderRedFlagMessage('redflag.fever.temperature', { value: '38.3', unit: 'k' })).toThrow(RangeError);
    expect(() => renderRedFlagMessage('redflag.fever.temperature', { value: '38.3' })).toThrow(RangeError);
    expect(() => renderRedFlagMessage('redflag.no_bm_gas', {})).toThrow(RangeError);
  });

  it('throws on a missing param', () => {
    expect(() => renderRedFlagMessage('redflag.severe_pain', { symptom: 'belly pain' })).toThrow(RangeError);
    expect(() => renderRedFlagMessage('redflag.vomiting_repeated', {})).toThrow(RangeError);
  });

  it('banned-word scan over every red-flag template (T33)', () => {
    const BANNED =
      /emergency|call 911|infection|should|diagnos|!|\b(causes|triggers|because of|safe|unsafe|recommend|improving|worsening)\b/i;
    const samples: Record<RedFlagMessageKey, Record<string, string>> = {
      'redflag.bleeding': {},
      'redflag.severe_pain': { symptom: 'incision pain', severity: '10' },
      'redflag.fever.symptom': {},
      'redflag.vomiting_repeated': { count: '12' },
      'redflag.fever.temperature': { value: '101.0', unit: 'f' },
      'redflag.severe_pain.checkin': { severity: '9' },
      'redflag.no_bm_gas': { days: '3' },
      'redflag.no_output_gas': { days: '1' },
    };
    expect(Object.keys(samples).sort()).toEqual(Object.values(RED_FLAG_MESSAGE_KEYS).sort());
    for (const [key, params] of Object.entries(samples) as [RedFlagMessageKey, Record<string, string>][]) {
      const text = renderRedFlagMessage(key, params);
      expect(text).not.toMatch(BANNED);
      expect(text).toMatch(/^Noted: .+\. Consider mentioning it to your care team\.$/);
    }
  });
});

describe('red-flag alert fields (AC23, AC33)', () => {
  it('static provider → unread red_flag/static alert with the rendered message; parses as an Alert', () => {
    const fields = redFlagAlertFields(RedFlagRules, {
      ruleId: 'redflag.severe_pain',
      messageKey: 'redflag.severe_pain',
      params: { symptom: 'belly pain', severity: '9' },
      relatedType: 'reaction',
      relatedId: '30000000-0000-4000-8000-000000000001',
      localDate: '2026-10-24',
      dedupKey: 'redflag.severe_pain:2026-10-24',
    });
    expect(fields).toEqual({
      kind: 'red_flag',
      source: 'static',
      status: 'unread',
      message: 'Noted: belly pain at 9/10. Consider mentioning it to your care team.',
      messageKey: 'redflag.severe_pain',
      messageParams: { symptom: 'belly pain', severity: '9' },
      relatedType: 'reaction',
      relatedId: '30000000-0000-4000-8000-000000000001',
      ruleId: 'redflag.severe_pain',
      dedupKey: 'redflag.severe_pain:2026-10-24',
    });
    const alert = {
      id: 'e7f6d5c4-b3a2-4918-8f7e-6d5c4b3a2918',
      createdAt: '2026-10-24T18:55:00.000Z',
      updatedAt: '2026-10-24T18:55:00.000Z',
      tz: 'America/Chicago',
      schemaVersion: 1,
      ...fields,
    };
    expect(AlertSchema.parse(alert)).toEqual(alert);
  });
});
