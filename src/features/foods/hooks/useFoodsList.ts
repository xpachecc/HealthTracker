// Foods list (spec 004 AC32, spec 012; UX §6.11): inclusion rule, filter, sort — pure `selectFoods` plus a live hook
// that joins the per-food summary (eaten N · symptoms after M) computed in one pass over meals and reactions.
import { useLiveQuery } from 'dexie-react-hooks';
import { useServices } from '../../../app/providers';
import { summarizeFoods, type FoodSummary } from '../../../domain/correlation/food-summary';
import type { Food, Tolerance } from '../../../domain/schemas/food';

export type FoodFilter = 'all' | Tolerance;
export type FoodSort = 'recent' | 'most' | 'az' | 'status' | 'symptoms';

export interface FoodListOptions {
  filter: FoodFilter;
  sort: FoodSort;
  showHidden: boolean;
  includeBuiltIn: boolean;
}

const STATUS_ORDER: Readonly<Record<Tolerance, number>> = { tolerated: 0, caution: 1, avoid: 2, not_tried: 3 };
const time = (iso: string | undefined) => (iso === undefined ? -Infinity : Date.parse(iso));
const byName = (a: Food, b: Food) => a.name.localeCompare(b.name);
const NONE: FoodSummary = { n: 0, m: 0 };

/** Summary of a food; foods never eaten have `{ n: 0, m: 0 }`. */
export const summaryOf = (summary: ReadonlyMap<string, FoodSummary>, foodId: string): FoodSummary =>
  summary.get(foodId) ?? NONE;

/**
 * AC32: live foods that are user-created, or eaten ≥ 1 time (`useCount`), or have a status other than Not tried;
 * unused built-in (seed) foods only with "Include built-in foods"; hidden foods only with "Show hidden foods".
 */
export function selectFoods(
  foods: readonly Food[],
  { filter, sort, showHidden, includeBuiltIn }: FoodListOptions,
  summary: ReadonlyMap<string, FoodSummary> = new Map(),
): Food[] {
  const included = foods.filter(
    (food) =>
      food.deletedAt === undefined &&
      (showHidden || food.hiddenAt === undefined) &&
      (includeBuiltIn || food.seedKey === undefined || food.useCount > 0 || food.tolerance !== 'not_tried') &&
      (filter === 'all' || food.tolerance === filter),
  );
  const compare: Record<FoodSort, (a: Food, b: Food) => number> = {
    recent: (a, b) => time(b.lastUsedAt) - time(a.lastUsedAt) || byName(a, b),
    most: (a, b) => b.useCount - a.useCount || byName(a, b),
    az: byName,
    status: (a, b) => STATUS_ORDER[a.tolerance] - STATUS_ORDER[b.tolerance] || byName(a, b),
    // Spec 012 AC3: M descending, then N descending, then A–Z.
    symptoms: (a, b) => {
      const sa = summaryOf(summary, a.id);
      const sb = summaryOf(summary, b.id);
      return sb.m - sa.m || sb.n - sa.n || byName(a, b);
    },
  };
  return [...included].sort(compare[sort]);
}

export interface FoodsListData {
  foods: Food[];
  /** Per food id (spec 012); absent = never eaten. */
  summary: ReadonlyMap<string, FoodSummary>;
  /** Spec 012 AC4: any listed food was followed by a linked symptom (show the observation caveat). */
  anySymptomsAfter: boolean;
}

/** `undefined` while loading. Counts update live when foods, meals or reactions change (spec 012). */
export function useFoodsList(options: FoodListOptions): FoodsListData | undefined {
  const { repos } = useServices();
  const data = useLiveQuery(async () => {
    const [foods, meals, reactions] = await Promise.all([repos.foods.all(), repos.meals.all(), repos.reactions.all()]);
    return { foods, summary: summarizeFoods(meals, reactions) };
  }, [repos.foods, repos.meals, repos.reactions]);
  if (data === undefined) return undefined;
  const foods = selectFoods(data.foods, options, data.summary);
  const anySymptomsAfter = foods.some((food) => summaryOf(data.summary, food.id).m > 0);
  return { foods, summary: data.summary, anySymptomsAfter };
}
