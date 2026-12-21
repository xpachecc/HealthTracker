import { describe, expect, it } from 'vitest';
import { buildFood } from '../../test/factories/food';
import { FOOD_ISSUES, FoodSchema, type FoodInput } from './food';

const base: FoodInput = {
  id: '9a3e5c1d-2b4f-4c6a-8e7d-0f1a2b3c4d5e',
  createdAt: '2026-10-24T13:05:00.000Z',
  updatedAt: '2026-10-24T13:05:00.000Z',
  tz: 'America/Chicago',
  schemaVersion: 1,
  name: 'Ice pop',
  nameKey: 'ice pop',
  defaultUnit: 'piece',
  isFluidDefault: true,
  useCount: 0,
};

function issues(input: Record<string, unknown>): string[] {
  const result = FoodSchema.safeParse({ ...base, ...input });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
}

const ok = (input: Record<string, unknown>) => expect(issues(input)).toEqual([]);
const bad = (input: Record<string, unknown>) => expect(issues(input)).not.toEqual([]);

describe('FoodSchema (DATA_MODEL §3.4, DM-004-1/2)', () => {
  it('applies defaults: tags [], tolerance not_tried, isFavorite false', () => {
    expect(FoodSchema.parse(base)).toMatchObject({ tags: [], tolerance: 'not_tried', isFavorite: false });
  });

  it('is strict', () => {
    bad({ extra: true });
    bad({ fluidMl: 10 });
  });

  it('name 1–120 chars (trimmed), brand ≤ 80', () => {
    bad({ name: '' });
    bad({ name: '   ' });
    ok({ name: 'x'.repeat(120) });
    bad({ name: 'x'.repeat(121) });
    ok({ brand: 'b'.repeat(80) });
    bad({ brand: 'b'.repeat(81) });
  });

  it('requires nameKey, defaultUnit, isFluidDefault, useCount', () => {
    for (const key of ['nameKey', 'defaultUnit', 'isFluidDefault', 'useCount'] as const) {
      const input: Record<string, unknown> = { ...base };
      delete input[key];
      expect(FoodSchema.safeParse(input).success, key).toBe(false);
    }
  });

  it('validates enums and numbers', () => {
    bad({ defaultUnit: 'litre' });
    bad({ defaultPreparation: 'scrambled' });
    ok({ defaultPreparation: 'as_is' });
    bad({ earliestStage: 'liquid' });
    ok({ earliestStage: 'regular' });
    bad({ tolerance: 'bad' });
    ok({ tolerance: 'avoid' });
    bad({ defaultQuantity: 0 });
    ok({ defaultQuantity: 0.5 });
    bad({ proteinGPerUnit: -1 });
    ok({ proteinGPerUnit: 0, fiberGPerUnit: 2.5 });
    bad({ useCount: -1 });
    bad({ useCount: 1.5 });
  });

  it('accepts hiddenAt, lastUsedAt, toleranceUpdatedAt as instants and seedKey', () => {
    ok({ hiddenAt: '2026-10-24T13:05:00.000Z', lastUsedAt: '2026-10-24T13:05:00.000Z', seedKey: 'ice_pop' });
    bad({ hiddenAt: '2026-10-24' });
  });

  it('mlPerUnit: > 0, ≤ 2,000, only for piece/serving/bites/sips default units', () => {
    for (const unit of ['piece', 'serving', 'bites', 'sips']) ok({ defaultUnit: unit, mlPerUnit: 60 });
    ok({ mlPerUnit: 2000 });
    bad({ mlPerUnit: 0 });
    bad({ mlPerUnit: 2000.5 });
    for (const unit of ['cup', 'tbsp', 'tsp', 'fl_oz', 'ml', 'g', 'oz']) {
      expect(issues({ defaultUnit: unit, mlPerUnit: 60 })).toEqual([`mlPerUnit:${FOOD_ISSUES.mlPerUnitNotAllowed}`]);
    }
  });

  it('factory builds a valid Food', () => {
    const food = buildFood();
    expect(FoodSchema.parse(food)).toEqual(food);
    expect(buildFood({ brand: 'Swanson' }).brand).toBe('Swanson');
  });
});
