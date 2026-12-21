// "Repeat yesterday's <type>" and "Log again" (spec 004 §B12, AC3, AC4). Pure.
import type { InstantString, LocalDateString } from '../schemas/common';
import { isValidLocalDate } from '../schemas/common';
import type { Meal, MealItem, MealType } from '../schemas/meal';

/** Structural id source (the application's `IdGenerator` satisfies it). */
export interface UuidSource {
  uuid(): string;
}

export interface RepeatedMeal {
  eatenAt: InstantString;
  mealType: MealType;
  items: MealItem[];
}

/** New meal values from `source`: every item field copied with a new item id, same `mealType`, `eatenAt` = now, notes dropped. */
export function copyMealForRepeat(source: Pick<Meal, 'mealType' | 'items'>, ids: UuidSource, now: Date): RepeatedMeal {
  return {
    eatenAt: now.toISOString(),
    mealType: source.mealType,
    items: source.items.map((item) => ({ ...item, id: ids.uuid() })),
  };
}

/** The calendar day before `date`. */
export function previousLocalDate(date: LocalDateString): LocalDateString {
  if (!isValidLocalDate(date)) throw new RangeError('Expected a valid YYYY-MM-DD date');
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day - 1)).toISOString().slice(0, 10);
}

/** The latest live meal on `today − 1` with `mealType`, or `undefined` (chip hidden). */
export function repeatCandidate<T extends Pick<Meal, 'localDate' | 'mealType' | 'eatenAt' | 'deletedAt'>>(
  meals: readonly T[],
  today: LocalDateString,
  mealType: MealType,
): T | undefined {
  const yesterday = previousLocalDate(today);
  let latest: T | undefined;
  for (const meal of meals) {
    if (meal.deletedAt !== undefined || meal.localDate !== yesterday || meal.mealType !== mealType) continue;
    if (latest === undefined || Date.parse(meal.eatenAt) > Date.parse(latest.eatenAt)) latest = meal;
  }
  return latest;
}
