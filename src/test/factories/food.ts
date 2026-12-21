import { FoodSchema, type Food, type FoodInput } from '../../domain/schemas/food';

/** A valid synthetic user-created Food ("Chicken broth, clear", no brand), parsed through the real schema. */
export function buildFood(overrides: Partial<FoodInput> = {}): Food {
  return FoodSchema.parse({
    id: '9a3e5c1d-2b4f-4c6a-8e7d-0f1a2b3c4d5e',
    createdAt: '2026-10-24T13:05:00.000Z',
    updatedAt: '2026-10-24T13:05:00.000Z',
    tz: 'America/Chicago',
    schemaVersion: 1,
    name: 'Chicken broth, clear',
    nameKey: 'chicken broth clear',
    tags: ['poultry'],
    defaultUnit: 'cup',
    defaultQuantity: 1,
    defaultPreparation: 'boiled',
    isFluidDefault: true,
    tolerance: 'not_tried',
    isFavorite: false,
    useCount: 0,
    ...overrides,
  });
}
