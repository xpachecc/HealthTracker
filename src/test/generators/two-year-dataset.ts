// Two-year synthetic dataset for perf smoke tests (ARCH §14). Stub: the seeded PRNG and dataset frame; each feature
// spec adds a generator for its tables (meals, reactions, check-ins, …). Synthetic data only.
import type { UserTableName } from '../../domain/schemas/export-envelope';
import { generateFoods, generateMeals } from './meal-dataset';

/** Reference sizes from ARCH §14. */
export const REFERENCE_DATASET = {
  days: 730,
  meals: 5000,
  mealItems: 10000,
  foods: 600,
  reactions: 3000,
  dailyHealth: 730,
  exerciseSessions: 1500,
  goals: 20,
  alerts: 5000,
  changes: 30000,
} as const;

/** Deterministic PRNG (mulberry32): same seed → same sequence, values in [0, 1). */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface TwoYearDataset {
  seed: number;
  /** First LocalDate of the dataset. */
  startDate: string;
  days: number;
  tables: Partial<Record<UserTableName, unknown[]>>;
}

export interface DatasetOptions {
  seed?: number;
  startDate?: string;
}

/** Returns the dataset frame; feature specs extend it with their table generators (spec 004: foods, meals). */
export function generateTwoYearDataset({ seed = 1, startDate = '2024-10-24' }: DatasetOptions = {}): TwoYearDataset {
  const rng = createRng(seed);
  const foods = generateFoods(REFERENCE_DATASET.foods, `${startDate}T00:00:00.000Z`);
  const meals = generateMeals(rng, foods, {
    startDate,
    days: REFERENCE_DATASET.days,
    mealCount: REFERENCE_DATASET.meals,
    itemsPerMeal: REFERENCE_DATASET.mealItems / REFERENCE_DATASET.meals,
  });
  return { seed, startDate, days: REFERENCE_DATASET.days, tables: { foods, meals } };
}
