// Perf smoke (spec 004 plan B6, ARCH §14): food evidence for one food over the two-year dataset < 50 ms (×3 in CI).
import { describe, expect, it } from 'vitest';
import { foodEvidence, type EvidenceReaction } from '../../domain/correlation/exposures';
import { STAGE_CODES } from '../../domain/reference/diet-stages';
import type { Food } from '../../domain/schemas/food';
import type { Meal } from '../../domain/schemas/meal';
import { buildDietStageEntry } from '../factories/diet-stage-entry';
import { REFERENCE_DATASET, createRng, generateTwoYearDataset } from '../generators/two-year-dataset';
import { syntheticId } from '../generators/meal-dataset';

const BUDGET_MS = 50 * (process.env.CI ? 3 : 1);

describe('foodEvidence perf (two-year dataset)', () => {
  const dataset = generateTwoYearDataset({ seed: 4 });
  const foods = dataset.tables.foods as Food[];
  const meals = dataset.tables.meals as Meal[];
  const rng = createRng(40);
  const reactions: EvidenceReaction[] = Array.from({ length: REFERENCE_DATASET.reactions }, (_, i) => {
    const notFoodRelated = rng() < 0.1;
    const linked = Array.from(
      { length: 1 + Math.floor(rng() * 2) },
      () => meals[Math.floor(rng() * meals.length)]?.id ?? '',
    );
    return { id: syntheticId(60, i), mealIds: notFoodRelated ? [] : [...new Set(linked)], notFoodRelated };
  });
  // Seven stage periods spread over the first year, the last one open.
  const stageEntries = STAGE_CODES.map((stageCode, i) =>
    buildDietStageEntry({
      id: syntheticId(70, i),
      stageCode,
      startedAt: new Date(Date.UTC(2024, 9, 24 + i * 45)).toISOString(),
      ...(i < STAGE_CODES.length - 1 ? { endedAt: new Date(Date.UTC(2024, 9, 24 + (i + 1) * 45)).toISOString() } : {}),
      direction: i === 0 ? 'start' : 'advance',
    }),
  );

  it('has the reference sizes', () => {
    expect(foods).toHaveLength(REFERENCE_DATASET.foods);
    expect(meals).toHaveLength(REFERENCE_DATASET.meals);
    expect(meals.reduce((sum, meal) => sum + meal.items.length, 0)).toBe(REFERENCE_DATASET.mealItems);
  });

  it(`evidence for the most-eaten food runs in < ${BUDGET_MS} ms`, () => {
    const counts = new Map<string, number>();
    for (const meal of meals) for (const id of meal.foodIds) counts.set(id, (counts.get(id) ?? 0) + 1);
    const [topFood] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0] ?? [];
    if (topFood === undefined) throw new Error('no meals generated');

    foodEvidence(topFood, meals, reactions, stageEntries); // warm-up
    const start = performance.now();
    const evidence = foodEvidence(topFood, meals, reactions, stageEntries);
    const elapsed = performance.now() - start;

    expect(evidence.n).toBeGreaterThan(100);
    expect(evidence.byStage.reduce((sum, row) => sum + row.n, 0)).toBe(evidence.n);
    expect(elapsed).toBeLessThan(BUDGET_MS);
  });
});
