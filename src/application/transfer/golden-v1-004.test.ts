// Spec 004 T38 (export impact): the golden v1 export holds the 004 rows and round-trips through the current strict
// schemas unchanged. Golden files are kept forever (testing.md); never regenerate this one.
import { describe, expect, it } from 'vitest';
import golden from '../../test/fixtures/export/v1.json';
import { mealFoodIds, mealLocalDate } from '../../domain/meals/derive';
import { ExportEnvelopeV1Schema } from '../../domain/schemas/export-envelope';

describe('golden export v1.json (T38)', () => {
  const parsed = ExportEnvelopeV1Schema.parse(golden);

  it('parses with the current schemas and re-serializes deep-equal', () => {
    expect(JSON.parse(JSON.stringify(parsed))).toEqual(golden);
  });

  it('contains a seed food, a branded user food and a hidden food', () => {
    const foods = parsed.tables.foods;
    expect(foods.some((f) => f.seedKey !== undefined)).toBe(true);
    expect(foods.some((f) => f.seedKey === undefined && f.brand !== undefined)).toBe(true);
    expect(foods.some((f) => f.hiddenAt !== undefined)).toBe(true);
    expect(foods.some((f) => f.mlPerUnit !== undefined)).toBe(true);
  });

  it('contains a meal with 3 items covering as_is, other + preparationOther, percentEaten and mlPerUnit', () => {
    const [meal] = parsed.tables.meals;
    expect(meal?.items).toHaveLength(3);
    const items = meal?.items ?? [];
    expect(items.some((i) => i.preparation === 'as_is')).toBe(true);
    expect(items.some((i) => i.preparation === 'other' && i.preparationOther !== undefined)).toBe(true);
    expect(items.some((i) => i.percentEaten !== undefined)).toBe(true);
    expect(items.some((i) => i.mlPerUnit !== undefined)).toBe(true);
    // Derived fields in the file equal what import recomputes.
    expect(meal?.foodIds).toEqual(mealFoodIds(items));
    expect(meal?.localDate).toBe(mealLocalDate(meal?.eatenAt ?? '', meal?.tz ?? ''));
  });

  it('contains both alert rule kinds with the AC17 fields', () => {
    const alerts = parsed.tables.alerts;
    expect(alerts.map((a) => a.ruleId).sort()).toEqual(['constraint.match', 'stage.earliest_after_current']);
    for (const alert of alerts) {
      expect(alert).toMatchObject({
        kind: 'stage_note',
        source: 'rules',
        relatedType: 'meal_item',
        refinementStatus: 'not_applicable',
      });
      expect(alert.messageKey).toBeDefined();
      expect(alert.dedupKey).toMatch(/^(stage|constraint):/);
    }
  });
});
