import { describe, expect, it } from 'vitest';
import { buildMeal, buildMealItem } from '../../test/factories/meal';
import { MEAL_ISSUES, MealItemSchema, MealSchema, mealSchemaAt, type MealItemInput } from './meal';

const item: MealItemInput = {
  id: '5d2c8b1a-7e3f-4a9b-b6c5-1d2e3f4a5b6c',
  foodId: '9a3e5c1d-2b4f-4c6a-8e7d-0f1a2b3c4d5e',
  foodName: 'Water',
  preparation: 'as_is',
  quantity: 8,
  unit: 'fl_oz',
  isFluid: true,
};

function itemIssues(input: Record<string, unknown>): string[] {
  const result = MealItemSchema.safeParse({ ...item, ...input });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
}
const okItem = (input: Record<string, unknown>) => expect(itemIssues(input)).toEqual([]);
const badItem = (input: Record<string, unknown>) => expect(itemIssues(input)).not.toEqual([]);

describe('MealItemSchema (DATA_MODEL §3.6, spec 004 B2, DM-004-3/4)', () => {
  it('parses a minimal item and is strict', () => {
    expect(MealItemSchema.parse(item)).toEqual(item);
    badItem({ extra: 1 });
    badItem({ fluidMl: 236 });
  });

  it('preparation is required and accepts all nine codes incl. as_is', () => {
    const input: Record<string, unknown> = { ...item };
    delete input.preparation;
    expect(MealItemSchema.safeParse(input).success).toBe(false);
    for (const p of ['as_is', 'raw', 'boiled', 'steamed', 'baked', 'fried', 'grilled', 'pureed']) okItem({ preparation: p });
    badItem({ preparation: 'scrambled' });
  });

  it('"other" without text is rejected; with text ≤ 60 chars accepted (AC11)', () => {
    expect(itemIssues({ preparation: 'other' })).toEqual([`preparationOther:${MEAL_ISSUES.preparationOtherRequired}`]);
    badItem({ preparation: 'other', preparationOther: '   ' });
    okItem({ preparation: 'other', preparationOther: 'Air-fried' });
    okItem({ preparation: 'other', preparationOther: 'x'.repeat(60) });
    badItem({ preparation: 'other', preparationOther: 'x'.repeat(61) });
  });

  it('preparationOther is not allowed unless preparation is "other"', () => {
    expect(itemIssues({ preparation: 'boiled', preparationOther: 'x' })).toEqual([
      `preparationOther:${MEAL_ISSUES.preparationOtherNotAllowed}`,
    ]);
  });

  it('quantity > 0 and ≤ 10,000 (AC13)', () => {
    badItem({ quantity: 0 });
    badItem({ quantity: -1 });
    badItem({ quantity: 10_000.01 });
    badItem({ quantity: Number.NaN });
    okItem({ quantity: 10_000 });
    okItem({ quantity: 0.25 });
  });

  it('percentEaten is an integer 0–100', () => {
    for (const p of [0, 25, 50, 75, 100]) okItem({ percentEaten: p });
    badItem({ percentEaten: -1 });
    badItem({ percentEaten: 101 });
    badItem({ percentEaten: 33.3 });
  });

  it('proteinG / fiberG ≥ 0', () => {
    okItem({ proteinG: 0, fiberG: 0 });
    okItem({ proteinG: 10, fiberG: 2.5 });
    badItem({ proteinG: -0.1 });
    badItem({ fiberG: -1 });
  });

  it('foodName 1–120, brand ≤ 80', () => {
    badItem({ foodName: '' });
    badItem({ foodName: 'x'.repeat(121) });
    okItem({ brand: 'b'.repeat(80) });
    badItem({ brand: 'b'.repeat(81) });
  });

  it('unit must be one of the 11 quantity units', () => {
    for (const u of ['cup', 'tbsp', 'tsp', 'oz', 'fl_oz', 'g', 'ml', 'piece', 'serving', 'bites', 'sips']) okItem({ unit: u });
    badItem({ unit: 'litre' });
  });

  it('mlPerUnit > 0, ≤ 2,000 and only on a count unit (piece/serving/bites/sips)', () => {
    okItem({ unit: 'piece', mlPerUnit: 60 });
    okItem({ unit: 'sips', mlPerUnit: 2000 });
    badItem({ unit: 'piece', mlPerUnit: 0 });
    badItem({ unit: 'piece', mlPerUnit: 2001 });
    expect(itemIssues({ unit: 'fl_oz', mlPerUnit: 30 })).toEqual([`mlPerUnit:${MEAL_ISSUES.mlPerUnitNotAllowed}`]);
    badItem({ unit: 'oz', mlPerUnit: 30 });
  });

  it('factory builds a valid item', () => {
    expect(MealItemSchema.parse(buildMealItem())).toEqual(buildMealItem());
  });
});

describe('MealSchema (DATA_MODEL §3.5, spec 004 B2)', () => {
  it('factory builds a valid meal', () => {
    const meal = buildMeal();
    expect(MealSchema.parse(meal)).toEqual(meal);
    expect(meal.foodIds).toEqual([meal.items[0]?.foodId]);
  });

  it('requires 1–30 items', () => {
    const one = buildMealItem();
    const many = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ ...one, id: `5d2c8b1a-7e3f-4a9b-b6c5-${String(i).padStart(12, '0')}` }));
    expect(MealSchema.safeParse({ ...buildMeal(), items: [] }).success).toBe(false);
    expect(MealSchema.safeParse({ ...buildMeal(), items: many(30) }).success).toBe(true);
    expect(MealSchema.safeParse({ ...buildMeal(), items: many(31) }).success).toBe(false);
  });

  it('validates every item with the item rules', () => {
    const bad = { ...buildMealItem(), preparation: 'other' };
    expect(MealSchema.safeParse({ ...buildMeal(), items: [bad] }).success).toBe(false);
  });

  it('mealType enum, notes ≤ 2,000, strict', () => {
    expect(MealSchema.safeParse({ ...buildMeal(), mealType: 'brunch' }).success).toBe(false);
    expect(MealSchema.safeParse({ ...buildMeal(), mealType: 'drink' }).success).toBe(true);
    expect(MealSchema.safeParse({ ...buildMeal(), notes: 'n'.repeat(2000) }).success).toBe(true);
    expect(MealSchema.safeParse({ ...buildMeal(), notes: 'n'.repeat(2001) }).success).toBe(false);
    expect(MealSchema.safeParse({ ...buildMeal(), mealCount: 1 }).success).toBe(false);
    expect(MealSchema.safeParse({ ...buildMeal(), stageCode: 'soft' }).success).toBe(false);
  });

  it('requires localDate and foodIds', () => {
    const meal: Record<string, unknown> = { ...buildMeal() };
    delete meal.localDate;
    expect(MealSchema.safeParse(meal).success).toBe(false);
    const meal2: Record<string, unknown> = { ...buildMeal() };
    delete meal2.foodIds;
    expect(MealSchema.safeParse(meal2).success).toBe(false);
  });

  it('static MealSchema does not limit eatenAt; mealSchemaAt(now) allows up to now + 5 min, backdating unlimited', () => {
    const now = new Date('2026-10-24T17:40:00.000Z');
    const at = (eatenAt: string) => mealSchemaAt(now).safeParse({ ...buildMeal(), eatenAt });
    expect(at('2026-10-24T17:45:00.000Z').success).toBe(true);
    const late = at('2026-10-24T17:45:00.001Z');
    expect(late.success).toBe(false);
    expect(late.success ? [] : late.error.issues.map((i) => i.message)).toEqual([MEAL_ISSUES.eatenAtInFuture]);
    expect(at('2020-01-01T00:00:00.000Z').success).toBe(true);
    expect(MealSchema.safeParse({ ...buildMeal(), eatenAt: '2030-01-01T00:00:00.000Z' }).success).toBe(true);
  });
});
