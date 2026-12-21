// Perf smoke (spec 005 C1, CC-5 "Reaction meal suggestions < 30 ms", ARCH §14): the suggestion query on a database
// holding the two-year dataset (×3 in CI). fake-indexeddb is slower than a real browser.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Food } from '../../domain/schemas/food';
import type { Meal } from '../../domain/schemas/meal';
import { generateTwoYearDataset } from '../generators/two-year-dataset';
import { FixedClock } from '../utils/FixedClock';
import { createTestServices, type TestServices } from '../utils/createTestServices';

const BUDGET_MS = 30 * (process.env.CI ? 3 : 1);
let test: TestServices;

beforeAll(async () => {
  test = await createTestServices({ clock: new FixedClock('2026-10-23T19:00:00.000Z') });
  const dataset = generateTwoYearDataset({ seed: 5 });
  await test.repos.foods.bulkUpsert(dataset.tables.foods as Food[], { preserveTimestamps: true });
  await test.repos.meals.bulkUpsert(dataset.tables.meals as Meal[], { preserveTimestamps: true });
}, 120_000);

afterAll(async () => {
  await test.dispose();
});

describe('reaction meal suggestions perf (two-year dataset)', () => {
  it(`lists the 6 h window in < ${BUDGET_MS} ms`, async () => {
    const observedAt = test.clock.now().toISOString();
    await test.repos.meals.listSuggestions(observedAt, 360); // warm-up

    const start = performance.now();
    const meals = await test.repos.meals.listSuggestions(observedAt, 720);
    const elapsed = performance.now() - start;

    expect(meals.length).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(BUDGET_MS);
  });
});
