// Perf smoke (spec 004 T9 / AC8, ARCH §14): logMeal (3 items incl. one new food, stage + constraint rules) on a
// database holding the two-year dataset saves in < 100 ms (×3 in CI). fake-indexeddb is slower than a real browser.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Food } from '../../domain/schemas/food';
import type { Meal } from '../../domain/schemas/meal';
import { buildDietStageEntry } from '../factories/diet-stage-entry';
import { generateTwoYearDataset } from '../generators/two-year-dataset';
import { FixedClock } from '../utils/FixedClock';
import { createTestServices, type TestServices } from '../utils/createTestServices';

const BUDGET_MS = 100 * (process.env.CI ? 3 : 1);
let test: TestServices;

beforeAll(async () => {
  test = await createTestServices({ clock: new FixedClock('2026-10-24T17:40:00.000Z') });
  const dataset = generateTwoYearDataset({ seed: 9 });
  await test.repos.foods.bulkUpsert(dataset.tables.foods as Food[], { preserveTimestamps: true });
  await test.repos.meals.bulkUpsert(dataset.tables.meals as Meal[], { preserveTimestamps: true });
  await test.repos.dietStages.bulkUpsert(
    [
      buildDietStageEntry({
        id: crypto.randomUUID(),
        stageCode: 'soft',
        startedAt: '2026-10-01T05:00:00.000Z',
        direction: 'start',
      }),
    ],
    { preserveTimestamps: true },
  );
  await test.services.profile.update({ allergies: ['peanuts'], intolerances: ['lactose'], preferences: [] });
}, 120_000);

afterAll(async () => {
  await test.dispose();
});

describe('logMeal perf (two-year dataset)', () => {
  it(`saves a 3-item meal in < ${BUDGET_MS} ms`, async () => {
    const foods = await test.repos.foods.listAllLive();
    const pick = (name: string) => {
      const food = foods.find((f) => f.name === name);
      if (!food) throw new Error(name);
      return {
        foodId: food.id,
        foodName: food.name,
        preparation: 'as_is' as const,
        quantity: 1,
        unit: food.defaultUnit,
        isFluid: food.isFluidDefault,
      };
    };
    const draft = (n: number) => ({
      eatenAt: test.clock.now().toISOString(),
      mealType: 'lunch' as const,
      items: [
        pick('Milk'),
        pick('Apple, raw with skin'),
        {
          foodName: `Peanut toast ${n}`,
          preparation: 'baked' as const,
          quantity: 1,
          unit: 'piece' as const,
          isFluid: false,
        },
      ],
    });
    await test.services.meals.logMeal(draft(0)); // warm-up

    const start = performance.now();
    const { meal, alerts } = await test.services.meals.logMeal(draft(1));
    const elapsed = performance.now() - start;

    expect(meal.items).toHaveLength(3);
    expect(alerts.length).toBeGreaterThanOrEqual(3);
    expect(elapsed).toBeLessThan(BUDGET_MS);
  });
});
