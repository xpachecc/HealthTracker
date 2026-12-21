// Synthetic foods and meals for the two-year perf dataset (ARCH §14, spec 004 plan B6/C5/D1). Synthetic only. Every
// row is parsed through the real schemas (testing.md).
import { localDateOf } from '../../domain/dates/local-date';
import { normalizeName } from '../../domain/foods/normalize';
import { SEED_FOODS, SEED_ROW_DEFAULTS } from '../../domain/reference/seed-foods';
import { FoodSchema, type Food } from '../../domain/schemas/food';
import { MealSchema, type Meal, type MealType } from '../../domain/schemas/meal';

const TZ = 'America/Chicago';
const MEAL_TYPES: readonly MealType[] = ['breakfast', 'lunch', 'dinner', 'snack', 'drink'];
const PERCENTS: readonly (number | undefined)[] = [undefined, undefined, undefined, 100, 75, 50, 25, 0];

/** Deterministic UUID v4 from a namespace digit and a counter. */
export const syntheticId = (namespace: number, i: number): string =>
  `${String(namespace).padStart(8, '0')}-0000-4000-8000-${String(i).padStart(12, '0')}`;

function utcDay(startDate: string, offset: number): number {
  const [y, m, d] = startDate.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d + offset);
}

export function generateFoods(count: number, createdAt: string): Food[] {
  const meta = { createdAt, updatedAt: createdAt, tz: TZ, schemaVersion: 1 };
  const seeds = SEED_FOODS.map((row) =>
    FoodSchema.parse({ ...row, ...SEED_ROW_DEFAULTS, ...meta, nameKey: normalizeName(row.name) }),
  );
  const extra = Array.from({ length: Math.max(0, count - seeds.length) }, (_, i) =>
    FoodSchema.parse({
      id: syntheticId(30, i),
      ...meta,
      name: `Synthetic food ${i}`,
      nameKey: `synthetic food ${i}`,
      defaultUnit: 'cup',
      isFluidDefault: i % 5 === 0,
      useCount: 0,
    }),
  );
  return [...seeds, ...extra];
}

/** `mealCount` meals with `itemsPerMeal` items each, spread over `days` days; popular foods are picked more often. */
export function generateMeals(
  rng: () => number,
  foods: readonly Food[],
  {
    startDate,
    days,
    mealCount,
    itemsPerMeal,
  }: { startDate: string; days: number; mealCount: number; itemsPerMeal: number },
): Meal[] {
  const meals: Meal[] = [];
  for (let i = 0; i < mealCount; i++) {
    const day = Math.floor((i / mealCount) * days);
    const eatenAt = new Date(utcDay(startDate, day) + Math.floor(rng() * 86_400_000)).toISOString();
    const items = Array.from({ length: itemsPerMeal }, (_, j) => {
      const food = foods[Math.floor(rng() * rng() * foods.length)] as Food;
      const percentEaten = PERCENTS[Math.floor(rng() * PERCENTS.length)];
      return {
        id: syntheticId(40, i * itemsPerMeal + j),
        foodId: food.id,
        foodName: food.name,
        preparation: 'as_is',
        quantity: 1,
        unit: food.defaultUnit,
        isFluid: food.isFluidDefault,
        ...(percentEaten === undefined ? {} : { percentEaten }),
      };
    });
    meals.push(
      MealSchema.parse({
        id: syntheticId(50, i),
        createdAt: eatenAt,
        updatedAt: eatenAt,
        tz: TZ,
        schemaVersion: 1,
        eatenAt,
        localDate: localDateOf(eatenAt, TZ),
        mealType: MEAL_TYPES[Math.floor(rng() * MEAL_TYPES.length)],
        items,
        foodIds: [...new Set(items.map((item) => item.foodId))],
        ...(rng() < 0.02 ? { deletedAt: eatenAt } : {}),
      }),
    );
  }
  return meals;
}
