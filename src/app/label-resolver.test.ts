// Spec 007 B1/AC9: every stored code of each CSV-labelled vocabulary resolves to its feature label; unknown codes don't.
import { describe, expect, it } from 'vitest';
import { LABEL_VOCABULARIES, type LabelVocabulary } from '../application/ports/label-resolver';
import { STAGE_CODES } from '../domain/reference/diet-stages';
import { FOOD_CATEGORY_CODES } from '../domain/reference/food-categories';
import { OSTOMY_CONSISTENCY_CODES } from '../domain/schemas/daily-health';
import { PREPARATION_CODES } from '../domain/reference/preparations';
import { PROCEDURE_CODES } from '../domain/reference/procedures';
import { PAIN_LOCATION_CODES, SYMPTOM_CODES, SYMPTOM_GROUP_CODES } from '../domain/reference/symptoms';
import { QUANTITY_UNITS } from '../domain/reference/units';
import { ALERT_KINDS } from '../domain/schemas/alert';
import { TOLERANCES } from '../domain/schemas/food';
import { MEAL_TYPES } from '../domain/schemas/meal';
import { OSTOMY_TYPES } from '../domain/schemas/patient-profile';
import { createLabelResolver } from './label-resolver';

const CODES: Record<LabelVocabulary, readonly (string | number)[]> = {
  procedure: PROCEDURE_CODES,
  ostomy: OSTOMY_TYPES,
  dietStage: STAGE_CODES,
  foodCategory: FOOD_CATEGORY_CODES,
  tolerance: TOLERANCES,
  mealType: MEAL_TYPES,
  preparation: PREPARATION_CODES,
  unit: QUANTITY_UNITS,
  symptom: SYMPTOM_CODES,
  symptomGroup: SYMPTOM_GROUP_CODES,
  painLocation: PAIN_LOCATION_CODES,
  alertKind: ALERT_KINDS,
  sleepQuality: [1, 2, 3, 4],
  ostomyConsistency: OSTOMY_CONSISTENCY_CODES,
  careTeamRole: ['surgeon', 'oncologist', 'nurse', 'dietitian', 'gp'],
};

describe('LabelResolver', () => {
  const labels = createLabelResolver();

  it.each(LABEL_VOCABULARIES)('%s: every code has a non-empty label', (vocabulary) => {
    for (const code of CODES[vocabulary]) expect(labels.label(vocabulary, code)).toMatch(/\S/);
  });

  it('resolves known examples from the feature strings', () => {
    expect(labels.label('symptom', 'lower_gi.bloating')).toBe('Bloating');
    expect(labels.label('dietStage', 'full_liquid')).toBe('Full Liquid');
    expect(labels.label('tolerance', 'not_tried')).toBe('Not tried');
    expect(labels.label('alertKind', 'red_flag')).toBe('Care prompt');
    expect(labels.label('sleepQuality', 3)).toBe('Good');
  });

  it('returns undefined for unknown codes, custom symptoms and prototype keys', () => {
    expect(labels.label('symptom', 'custom:6f5e4d3c-2b1a-4098-8776-655443322110')).toBeUndefined();
    expect(labels.label('mealType', 'brunch')).toBeUndefined();
    expect(labels.label('unit', 'toString')).toBeUndefined();
  });
});
