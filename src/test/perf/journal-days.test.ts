// Perf smoke (spec 016 AC-13): the Journal's first 30 days from the two-year dataset plus daily check-ins, in < 1 s
// (×3 in CI). fake-indexeddb is slower than a real browser.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { moduleDefinitions } from '../../app/modules';
import { addDays, mergeDays } from '../../domain/journal/day-list';
import type { DailyHealth } from '../../domain/schemas/daily-health';
import type { Meal } from '../../domain/schemas/meal';
import type { Reaction } from '../../domain/schemas/reaction';
import { generateTwoYearDataset } from '../generators/two-year-dataset';
import { FixedClock } from '../utils/FixedClock';
import { createTestServices, type TestServices } from '../utils/createTestServices';

const BUDGET_MS = 1000 * (process.env.CI ? 3 : 1);
const START = '2024-10-24';
const TODAY = '2026-10-24';
let test: TestServices;

beforeAll(async () => {
  test = await createTestServices({ clock: new FixedClock(`${TODAY}T17:40:00.000Z`) });
  const at = (date: string) => `${date}T15:00:00.000Z`;
  const base = (date: string) => ({ createdAt: at(date), updatedAt: at(date), schemaVersion: 1, localDate: date, tz: 'UTC' });
  const days = Array.from({ length: 730 }, (_, i) => addDays(START, i));
  const id = (kind: string, n: number) => `00000000-0000-4000-${kind}-${String(n).padStart(12, '0')}`;
  await test.repos.meals.bulkUpsert(generateTwoYearDataset({ seed: 7 }).tables.meals as Meal[], { preserveTimestamps: true });
  await test.repos.dailyHealth.bulkUpsert(
    days.map((date, i) => ({ ...base(date), id: id('8001', i), mood: 6 }) as unknown as DailyHealth),
    { preserveTimestamps: true },
  );
  await test.repos.reactions.bulkUpsert(
    Array.from({ length: 1570 }, (_, i) => {
      const date = days[i % days.length] as string;
      return {
        ...base(date), id: id('8002', i), observedAt: at(date), mealIds: [], notFoodRelated: true,
        symptomCode: 'lower_gi.gas', symptomGroup: 'lower_gi', severity: 3,
      } as unknown as Reaction;
    }),
    { preserveTimestamps: true },
  );
}, 120_000);

afterAll(async () => {
  await test.dispose();
});

describe('Journal days perf (7,300 entries)', () => {
  it(`reads the first 30 days in < ${BUDGET_MS} ms`, async () => {
    const sources = moduleDefinitions.flatMap((module) => module.journalSources ?? []);
    const ctx = { repos: test.repos, clock: test.clock };
    const start = performance.now();
    const page = mergeDays(await Promise.all(sources.map((source) => source.dates(ctx, 31))), TODAY, 30);
    const counts = await Promise.all(
      page.dates.flatMap((date) => [
        ...sources.map((source) => source.counts?.(ctx, date)),
        ...sources.map((source) => source.mark?.(ctx, date)),
        ...sources.map((source) => source.label?.(ctx, date)),
      ]),
    );
    const elapsed = performance.now() - start;
    expect(page).toMatchObject({ more: true });
    expect(page.dates).toHaveLength(30);
    expect(counts.filter(Boolean).length).toBeGreaterThan(60);
    expect(elapsed).toBeLessThan(BUDGET_MS);
  }, 60_000);
});
