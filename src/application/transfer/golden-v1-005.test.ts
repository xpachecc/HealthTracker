// Spec 005 T40 (export impact): the golden v1 export `v1-005.json` — the 004 golden `v1.json` (kept unchanged) plus the
// 005 rows: a grouped pair (`entryGroupId`), a custom symptom, each link state (linked, not food-related), a vomiting
// reaction with `vomitCount`, a red-flag Alert and `settings.hiddenSymptomCodes` — round-trips through the current
// strict schemas unchanged. Golden files are kept forever (testing.md); never regenerate this one.
import { describe, expect, it } from 'vitest';
import golden from '../../test/fixtures/export/v1-005.json';
import golden004 from '../../test/fixtures/export/v1.json';
import { localDateOf } from '../../domain/dates/local-date';
import { linkState } from '../../domain/reactions/link-state';
import { ExportEnvelopeV1Schema } from '../../domain/schemas/export-envelope';

describe('golden export v1.json — spec 005 rows (T40)', () => {
  const parsed = ExportEnvelopeV1Schema.parse(golden);
  const { reactions, customSymptoms, alerts, settings } = parsed.tables;

  it('parses with the current schemas and re-serializes deep-equal', () => {
    expect(JSON.parse(JSON.stringify(parsed))).toEqual(golden);
  });

  it('extends the 004 golden file: its rows are all present and unchanged (except the new hidden symptom)', () => {
    const base = ExportEnvelopeV1Schema.parse(golden004);
    for (const table of ['profile', 'dietStageEntries', 'foods', 'meals'] as const) {
      expect(parsed.tables[table]).toEqual(base.tables[table]);
    }
    expect(alerts.filter((alert) => alert.kind === 'stage_note')).toEqual(base.tables.alerts);
    expect({ ...settings[0], hiddenSymptomCodes: [] }).toEqual(base.tables.settings[0]);
  });

  it('contains a grouped pair sharing entryGroupId and the shared fields', () => {
    const grouped = reactions.filter((r) => r.entryGroupId !== undefined);
    expect(grouped).toHaveLength(2);
    const [a, b] = grouped;
    expect(a?.entryGroupId).toBe(b?.entryGroupId);
    for (const key of [
      'observedAt',
      'mealIds',
      'notFoodRelated',
      'onsetMinutes',
      'durationMinutes',
      'notes',
    ] as const) {
      expect(a?.[key]).toEqual(b?.[key]);
    }
  });

  it('contains a custom symptom referenced as custom:<id> with its group', () => {
    const [custom] = customSymptoms;
    expect(custom).toMatchObject({ name: 'Gurgling', nameKey: 'gurgling', group: 'lower_gi' });
    expect(reactions.find((r) => r.symptomCode === `custom:${custom?.id}`)?.symptomGroup).toBe(custom?.group);
  });

  it('contains each link state and a vomiting reaction with vomitCount', () => {
    expect(new Set(reactions.map(linkState))).toEqual(new Set(['linked', 'not_food_related']));
    expect(reactions.find((r) => r.symptomCode === 'upper_gi.vomiting')?.vomitCount).toBe(3);
    // Derived localDate in the file equals what import recomputes.
    for (const r of reactions) expect(r.localDate).toBe(localDateOf(r.observedAt, r.tz));
  });

  it('contains a static red-flag Alert related to its reaction', () => {
    const redFlags = alerts.filter((alert) => alert.kind === 'red_flag');
    expect(redFlags).toHaveLength(1);
    expect(redFlags[0]).toMatchObject({
      source: 'static',
      relatedType: 'reaction',
      ruleId: 'redflag.vomiting_repeated',
      dedupKey: 'redflag.vomiting_repeated:2026-10-24',
      messageParams: { count: '3' },
    });
    expect(reactions.some((r) => r.id === redFlags[0]?.relatedId)).toBe(true);
  });

  it('contains settings.hiddenSymptomCodes', () => {
    expect(settings[0]?.hiddenSymptomCodes).toEqual(['lower_gi.urgency']);
  });
});
