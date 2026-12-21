// Perf smoke (spec 007 T5 / AC5, ARCH §14): ExportService.exportJson on a database holding the two-year dataset
// completes in < 3 s (×3 in CI), Blob built table by table. fake-indexeddb is slower than a real browser.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SinkFile } from '../../application/ports/file-sink';
import type { Food } from '../../domain/schemas/food';
import type { Meal } from '../../domain/schemas/meal';
import { generateTwoYearDataset } from '../generators/two-year-dataset';
import { FixedClock } from '../utils/FixedClock';
import { createTestServices, type TestServices } from '../utils/createTestServices';

const BUDGET_MS = 3000 * (process.env.CI ? 3 : 1);
let test: TestServices;
const saved: SinkFile[] = [];

beforeAll(async () => {
  test = await createTestServices({
    clock: new FixedClock('2026-10-24T17:40:00.000Z'),
    ports: { fileSink: { save: async (file) => (saved.push(file), 'downloaded') } },
  });
  const dataset = generateTwoYearDataset({ seed: 7 });
  await test.repos.foods.bulkUpsert(dataset.tables.foods as Food[], { preserveTimestamps: true });
  await test.repos.meals.bulkUpsert(dataset.tables.meals as Meal[], { preserveTimestamps: true });
}, 120_000);

afterAll(async () => {
  await test.dispose();
});

describe('JSON export perf (two-year dataset)', () => {
  it(`exports the backup in < ${BUDGET_MS} ms`, async () => {
    const start = performance.now();
    const result = await test.services.export.exportJson();
    const elapsed = performance.now() - start;

    expect(result.status).toBe('downloaded');
    expect(saved[0]?.blob.size).toBeGreaterThan(1_000_000);
    expect(elapsed).toBeLessThan(BUDGET_MS);
  }, 60_000);
});
