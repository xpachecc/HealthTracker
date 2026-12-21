// Food usage after an import (spec 007 AC26; master-plan spec gap "food usage counts after import", user default:
// recompute from meals). `useCount` = live meals containing the food (one per meal, as MealService counts it) and
// `lastUsedAt` = the newest such meal's save time (`createdAt`); absent when no live meal uses the food. Only foods
// whose values differ are written (through the base repository: `updatedAt` stamped, change row appended). Tolerance and
// every other field are never touched. Reconcile job of the `meals` module, on `import.completed`.
import type { Food } from '../../domain/schemas/food';
import type { Meal } from '../../domain/schemas/meal';
import type { EntityInput, FoodsRepository, MealsRepository, UnitOfWork } from '../../repositories/types';
import type { ReconcileJob } from '../reconcile';

export const FOOD_USAGE_JOB_ID = 'meals.recomputeFoodUsage';

export interface FoodUsage {
  useCount: number;
  lastUsedAt?: string;
}

/** Pure: usage per food id from the meals (tombstones ignored). */
export function foodUsage(meals: readonly Pick<Meal, 'items' | 'createdAt' | 'deletedAt'>[]): Map<string, FoodUsage> {
  const usage = new Map<string, FoodUsage>();
  for (const meal of meals) {
    if (meal.deletedAt !== undefined) continue;
    for (const foodId of new Set(meal.items.map((item) => item.foodId))) {
      const current = usage.get(foodId) ?? { useCount: 0 };
      current.useCount += 1;
      if (current.lastUsedAt === undefined || Date.parse(meal.createdAt) > Date.parse(current.lastUsedAt)) {
        current.lastUsedAt = meal.createdAt;
      }
      usage.set(foodId, current);
    }
  }
  return usage;
}

export interface FoodUsageDeps {
  foods: Pick<FoodsRepository, 'all' | 'put'>;
  meals: Pick<MealsRepository, 'all'>;
  uow: UnitOfWork;
}

/** Rewrites `useCount` / `lastUsedAt` where they differ from the meals; returns the number of foods written. */
export async function recomputeFoodUsage({ foods, meals, uow }: FoodUsageDeps): Promise<number> {
  return uow.run(['foods', 'meals'], async () => {
    const usage = foodUsage(await meals.all());
    let written = 0;
    for (const food of await foods.all({ includeDeleted: true })) {
      const next = usage.get(food.id) ?? { useCount: 0 };
      if (food.useCount === next.useCount && food.lastUsedAt === next.lastUsedAt) continue;
      const { lastUsedAt: _old, ...rest } = food;
      void _old; // replaced below
      const input: EntityInput<Food> = { ...rest, useCount: next.useCount };
      if (next.lastUsedAt !== undefined) input.lastUsedAt = next.lastUsedAt;
      await foods.put(input);
      written += 1;
    }
    return written;
  });
}

export function createFoodUsageReconcileJob(deps: FoodUsageDeps): ReconcileJob {
  return {
    id: FOOD_USAGE_JOB_ID,
    moduleId: 'meals',
    run: async (trigger) => {
      if (trigger === 'import.completed') await recomputeFoodUsage(deps);
    },
  };
}
