import {
  MealItemSchema,
  MealSchema,
  type Meal,
  type MealInput,
  type MealItem,
  type MealItemInput,
} from '../../domain/schemas/meal';

const FOOD_ID = '9a3e5c1d-2b4f-4c6a-8e7d-0f1a2b3c4d5e';

/** A valid synthetic MealItem (1 cup boiled chicken broth), parsed through the real schema. */
export function buildMealItem(overrides: Partial<MealItemInput> = {}): MealItem {
  return MealItemSchema.parse({
    id: '5d2c8b1a-7e3f-4a9b-b6c5-1d2e3f4a5b6c',
    foodId: FOOD_ID,
    foodName: 'Chicken broth, clear',
    preparation: 'boiled',
    quantity: 1,
    unit: 'cup',
    isFluid: true,
    ...overrides,
  });
}

/** A valid synthetic Meal (lunch at 12:40 Chicago time with one item), parsed through the real schema. */
export function buildMeal(overrides: Partial<MealInput> = {}): Meal {
  const items = overrides.items ?? [buildMealItem()];
  return MealSchema.parse({
    id: 'c4b3a291-8f7e-4d6c-9b5a-4e3d2c1b0a99',
    createdAt: '2026-10-24T17:40:00.000Z',
    updatedAt: '2026-10-24T17:40:00.000Z',
    tz: 'America/Chicago',
    schemaVersion: 1,
    eatenAt: '2026-10-24T17:40:00.000Z',
    localDate: '2026-10-24',
    mealType: 'lunch',
    foodIds: [...new Set(items.map((item) => item.foodId))],
    ...overrides,
    items,
  });
}
