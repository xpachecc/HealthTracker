// Today's derived numbers (spec 004 §B11, AC41–AC43; spec 006 AC19 fluid override): recomputed from live meals and
// the day's check-in on every change, never stored.
import { useLiveQuery } from 'dexie-react-hooks';
import { useServices } from '../../../app/providers';
import { buildDailyAggregate, type DailyAggregate } from '../../../domain/aggregates/daily-aggregates';
import type { Meal } from '../../../domain/schemas/meal';

export interface DailyMeals {
  aggregate: DailyAggregate;
  /** Live meals of the day, newest first. */
  meals: Meal[];
}

export function useDailyAggregate(localDate: string): DailyMeals | undefined {
  const { repos } = useServices();
  return useLiveQuery(async () => {
    const meals = await repos.meals.listByLocalDate(localDate);
    const foodIds = [...new Set(meals.flatMap((meal) => meal.foodIds))];
    const foods = await repos.foods.getMany(foodIds, { includeDeleted: true });
    // Effective fluids use the day's check-in override when set (spec 006 AC19, `effectiveFluidMl`).
    const checkIn = await repos.dailyHealth.getByLocalDate(localDate);
    const aggregate = buildDailyAggregate(localDate, meals, new Map(foods.map((food) => [food.id, food])), checkIn);
    return { aggregate, meals: [...meals].reverse() };
  }, [repos.meals, repos.foods, repos.dailyHealth, localDate]);
}
