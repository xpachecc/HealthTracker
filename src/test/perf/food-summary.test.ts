// Perf smoke (spec 012 A1 / AC6, ARCH §14): the foods-list summary over the two-year dataset (5,000 meals, 3,000
// reactions) in one pass < 200 ms (×3 in CI).
import { describe, expect, it } from 'vitest';
import { exposureCounts, type EvidenceReaction } from '../../domain/correlation/exposures';
import { summarizeFoods } from '../../domain/correlation/food-summary';
import type { Meal } from '../../domain/schemas/meal';
import { syntheticId } from '../generators/meal-dataset';
import { REFERENCE_DATASET, createRng, generateTwoYearDataset } from '../generators/two-year-dataset';

const BUDGET_MS = 200 * (process.env.CI ? 3 : 1);

describe('summarizeFoods perf (two-year dataset)', () => {
  const meals = generateTwoYearDataset({ seed: 12 }).tables.meals as Meal[];
  const rng = createRng(120);
  const reactions: EvidenceReaction[] = Array.from({ length: REFERENCE_DATASET.reactions }, (_, i) => {
    const notFoodRelated = rng() < 0.1;
    const linked = Array.from(
      { length: 1 + Math.floor(rng() * 2) },
      () => meals[Math.floor(rng() * meals.length)]?.id ?? '',
    );
    return { id: syntheticId(80, i), mealIds: notFoodRelated ? [] : [...new Set(linked)], notFoodRelated };
  });

  it(`summarizes every food in < ${BUDGET_MS} ms`, () => {
    const start = performance.now();
    const summary = summarizeFoods(meals, reactions);
    const elapsed = performance.now() - start;

    expect(summary.size).toBeGreaterThan(100);
    const counts = exposureCounts(meals);
    for (const [foodId, row] of summary) {
      expect(row.n).toBe(counts.get(foodId));
      expect(row.m).toBeLessThanOrEqual(row.n);
    }
    expect([...summary.values()].some((row) => row.m > 0)).toBe(true);
    expect(elapsed).toBeLessThan(BUDGET_MS);
  });
});
