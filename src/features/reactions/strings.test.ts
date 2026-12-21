import { describe, expect, it } from 'vitest';
import {
  PAIN_LOCATIONS,
  PAIN_LOCATION_CODES,
  SYMPTOMS,
  SYMPTOM_CODES,
  SYMPTOM_GROUPS,
} from '../../domain/reference/symptoms';
import { reactionStrings } from './strings';

describe('symptom reference and labels (spec 005 §Data "Symptom reference", ADR-0013)', () => {
  it('groups, codes and labels are exactly the spec table, in UI order (codes are a persistent contract)', () => {
    const table = SYMPTOM_GROUPS.map((group) => ({
      group: group.code,
      heading: reactionStrings.group[group.code],
      symptoms: group.symptoms.map((code) => `${code} = ${reactionStrings.symptom[code]}`),
    }));
    expect(table).toEqual([
      {
        group: 'upper_gi',
        heading: 'Stomach & digestion — upper',
        symptoms: [
          'upper_gi.nausea = Nausea',
          'upper_gi.vomiting = Vomiting',
          'upper_gi.reflux = Reflux/heartburn',
          'upper_gi.early_fullness = Early fullness',
          'upper_gi.low_appetite = Low appetite',
        ],
      },
      {
        group: 'lower_gi',
        heading: 'Bowel — lower',
        symptoms: [
          'lower_gi.bloating = Bloating',
          'lower_gi.gas = Gas',
          'lower_gi.cramping = Cramping',
          'lower_gi.diarrhea = Diarrhea',
          'lower_gi.constipation = Constipation',
          'lower_gi.urgency = Urgency',
          'lower_gi.lars_clustering = Clustering',
        ],
      },
      {
        group: 'pain_site',
        heading: 'Pain & surgical site',
        symptoms: [
          'pain_site.abdominal_pain = Belly pain',
          'pain_site.incision_pain = Incision pain',
          'pain_site.bleeding = Bleeding',
        ],
      },
      {
        group: 'systemic',
        heading: 'Whole body',
        symptoms: [
          'systemic.fatigue = Tired',
          'systemic.dizziness = Dizzy',
          'systemic.dumping = Sweaty/racing heart',
          'systemic.fever = Fever',
        ],
      },
    ]);
    expect(reactionStrings.yours).toBe('Yours');
  });

  it('has 19 built-in symptoms incl. pain_site.bleeding, each with its group and a label', () => {
    expect(SYMPTOMS).toHaveLength(19);
    expect(SYMPTOMS.map((s) => s.code)).toEqual([...SYMPTOM_CODES]);
    expect(Object.keys(reactionStrings.symptom)).toEqual([...SYMPTOM_CODES]);
    expect(SYMPTOMS).toContainEqual({ code: 'pain_site.bleeding', group: 'pain_site' });
    for (const s of SYMPTOMS) expect(s.code.startsWith(`${s.group}.`)).toBe(true);
  });

  it('Clustering and Sweaty/racing heart carry accessible descriptions; no other chip does', () => {
    expect(reactionStrings.symptomDescription).toEqual({
      'lower_gi.lars_clustering': 'frequent small bowel movements or leakage (LARS)',
      'systemic.dumping': 'after eating',
    });
  });

  it('pain locations: 9 codes and labels in chip order; only Stoma is ostomy-only (DM-005-4, AC20)', () => {
    expect(PAIN_LOCATIONS.map((l) => `${l.code} = ${reactionStrings.painLocation[l.code]}`)).toEqual([
      'upper_abdomen = Upper belly',
      'lower_center = Lower middle',
      'lower_left = Lower left',
      'lower_right = Lower right',
      'incision = Incision',
      'stoma = Stoma',
      'rectal = Rectal/bottom',
      'back = Back',
      'other = Other',
    ]);
    expect(Object.keys(reactionStrings.painLocation)).toEqual([...PAIN_LOCATION_CODES]);
    expect(PAIN_LOCATIONS.filter((l) => l.ostomyOnly).map((l) => l.code)).toEqual(['stoma']);
  });
});
