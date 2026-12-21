// Perf smoke (spec 007 C4, B3 budget, ARCH §14): Combine of a two-year backup into a device that already holds the
// most recent month of it (the "new phone, then restore" case: every row is compared, ~4,800 meals inserted, the
// overlap kept by LWW ties) completes in < 8 s (×3 in CI), inspect + commit. fake-indexeddb is slower than a real
// browser, and quadratic when overwriting indexed rows, so this suite measures inserts plus comparisons.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Food } from '../../domain/schemas/food';
import type { Meal } from '../../domain/schemas/meal';
import { buildEnvelope } from '../../domain/transfer/build-envelope';
import { generateTwoYearDataset } from '../generators/two-year-dataset';
import { FixedClock } from '../utils/FixedClock';
import { createTestServices, type TestServices } from '../utils/createTestServices';

const BUDGET_MS = 8000 * (process.env.CI ? 3 : 1);
let test: TestServices;
let file: File;
let localMeals = 0;

beforeAll(async () => {
  test = await createTestServices({ clock: new FixedClock('2026-10-24T17:40:00.000Z') });
  const dataset = generateTwoYearDataset({ seed: 13 });
  const foods = dataset.tables.foods as Food[];
  const meals = dataset.tables.meals as Meal[];
  const recent = meals.filter((meal) => meal.localDate >= '2026-09-24');
  localMeals = recent.length;
  await test.repos.foods.bulkUpsert(foods, { preserveTimestamps: true });
  await test.repos.meals.bulkUpsert(recent, { preserveTimestamps: true });
  const envelope = buildEnvelope(dataset.tables, {
    appVersion: '0.0.0',
    dbVersion: 1,
    exportedAt: '2026-10-24T16:00:00.000Z',
    exportedTz: 'America/Chicago',
  });
  file = new File([JSON.stringify(envelope, null, 2)], 'healthtracker-backup-2026-10-24.json');
}, 120_000);

afterAll(async () => {
  await test.dispose();
});

describe('Combine perf (two-year dataset)', () => {
  it(`plans and writes a Combine in < ${BUDGET_MS} ms`, async () => {
    const start = performance.now();
    const preview = await test.services.import.inspect(file, 'merge');
    if (preview.kind !== 'preview') throw new Error(`expected a preview, got ${preview.kind}`);
    const outcome = await test.services.import.commit(preview, { userBackupFirst: false });
    const elapsed = performance.now() - start;

    expect(localMeals).toBeGreaterThan(0);
    expect(preview.plan.counts.meals.inserted).toBeGreaterThan(4000);
    expect(outcome.kind).toBe('restored');
    expect(elapsed).toBeLessThan(BUDGET_MS);
  }, 120_000);
});
