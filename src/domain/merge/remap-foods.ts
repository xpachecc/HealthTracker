// Combine: foods matched by natural key (spec 007 AC30, spec 004 §B5). An incoming Food with no id match but a live local
// Food with equal (`nameKey`, `brandKey`) is not inserted; references to it are rewritten to the local id, `tolerance`
// + `toleranceUpdatedAt` come from the incoming food only when its `toleranceUpdatedAt` is later, and `isFavorite` =
// local OR incoming. Rows changed here get `updatedAt = now`. Pure.
import { normalizeName } from '../foods/normalize';
import { mealFoodIds } from '../meals/derive';
import type { Food } from '../schemas/food';
import type { Meal } from '../schemas/meal';

/** `brandKey = normalizeName(brand ?? '')` (spec 004 §B5). */
export function foodKey(food: Pick<Food, 'nameKey' | 'brand'>): string {
  return `${food.nameKey}\u0000${normalizeName(food.brand ?? '')}`;
}

export interface FoodMatches {
  /** Incoming food id → local food id. */
  idMap: Map<string, string>;
  /** Incoming foods matched to a local food, grouped by local id (in file order). */
  byLocalId: Map<string, Food[]>;
}

export function matchFoods(incoming: readonly Food[], local: readonly Food[]): FoodMatches {
  const localIds = new Set(local.map((food) => food.id));
  const liveByKey = new Map<string, Food>();
  for (const food of local) {
    if (food.deletedAt === undefined && !liveByKey.has(foodKey(food))) liveByKey.set(foodKey(food), food);
  }
  const idMap = new Map<string, string>();
  const byLocalId = new Map<string, Food[]>();
  for (const food of incoming) {
    if (localIds.has(food.id)) continue;
    const match = liveByKey.get(foodKey(food));
    if (match === undefined) continue;
    idMap.set(food.id, match.id);
    byLocalId.set(match.id, [...(byLocalId.get(match.id) ?? []), food]);
  }
  return { idMap, byLocalId };
}

const later = (a: string | undefined, b: string | undefined): boolean =>
  a !== undefined && (b === undefined || Date.parse(a) > Date.parse(b));

/** The local food with tolerance and favorite merged from its matched incoming foods, or `undefined` if unchanged. */
export function mergeMatchedFood(base: Food, matched: readonly Food[], now: string): Food | undefined {
  let tolerance = base.tolerance;
  let toleranceUpdatedAt = base.toleranceUpdatedAt;
  let isFavorite = base.isFavorite;
  for (const food of matched) {
    if (later(food.toleranceUpdatedAt, toleranceUpdatedAt)) {
      tolerance = food.tolerance;
      toleranceUpdatedAt = food.toleranceUpdatedAt;
    }
    isFavorite = isFavorite || food.isFavorite;
  }
  if (
    tolerance === base.tolerance &&
    toleranceUpdatedAt === base.toleranceUpdatedAt &&
    isFavorite === base.isFavorite
  ) {
    return undefined;
  }
  const merged: Food = { ...base, tolerance, isFavorite, updatedAt: now };
  if (toleranceUpdatedAt !== undefined) merged.toleranceUpdatedAt = toleranceUpdatedAt;
  return merged;
}

/** Rewrites remapped `MealItem.foodId`s and recomputes `foodIds`; returns the meal unchanged when nothing maps. */
export function remapMealFoods(meal: Meal, idMap: ReadonlyMap<string, string>, now: string): Meal {
  if (!meal.items.some((item) => idMap.has(item.foodId))) return meal;
  const items = meal.items.map((item) => {
    const foodId = idMap.get(item.foodId);
    return foodId === undefined ? item : { ...item, foodId };
  });
  return { ...meal, items, foodIds: mealFoodIds(items), updatedAt: now };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Rewrites a goal's `rule.params.foodId` (spec 009 reintroduction goals). Goals are a stub in v1, so the rule is read
 * structurally; a goal without a remapped food id is returned unchanged.
 */
export function remapGoalFood<T extends { updatedAt: string }>(
  goal: T,
  idMap: ReadonlyMap<string, string>,
  now: string,
): T {
  const rule: unknown = (goal as Record<string, unknown>).rule;
  if (!isRecord(rule) || !isRecord(rule.params) || typeof rule.params.foodId !== 'string') return goal;
  const foodId = idMap.get(rule.params.foodId);
  if (foodId === undefined) return goal;
  return { ...goal, rule: { ...rule, params: { ...rule.params, foodId } }, updatedAt: now };
}
