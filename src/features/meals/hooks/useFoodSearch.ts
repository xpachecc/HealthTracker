// Food search (spec 004 §B6, AC7, AC44 perf): in-memory list of live, non-hidden foods kept live by useLiveQuery.
// The search text stays in component state only — never in the URL, history state, title or logs.
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { useServices } from '../../../app/providers';
import { normalizeName } from '../../../domain/foods/normalize';
import type { Food } from '../../../domain/schemas/food';

export const SEARCH_LIMIT = 30;

export interface FoodSearchResult {
  results: Food[];
  /** False when the text is empty or a live food has exactly this `nameKey` and no brand (AC7). */
  showAddRow: boolean;
}

const time = (iso: string | undefined) => (iso === undefined ? 0 : Date.parse(iso));

/** 0 = whole-name prefix, 1 = any-word prefix, -1 = no match. */
function matchRank(nameKey: string, query: string): number {
  if (nameKey.startsWith(query)) return 0;
  return nameKey.split(' ').some((_, i, words) => words.slice(i).join(' ').startsWith(query)) ? 1 : -1;
}

/**
 * Pure ranking: `nameKey` prefix before any-word prefix (diacritic-insensitive via `normalizeName`), then `useCount`
 * desc, then `lastUsedAt` desc, then A–Z (deterministic tiebreak); at most 30 rows.
 */
export function searchFoods(foods: readonly Food[], text: string): FoodSearchResult {
  const query = normalizeName(text);
  if (query === '') return { results: [], showAddRow: false };
  const ranked: { food: Food; rank: number }[] = [];
  let exact = false;
  for (const food of foods) {
    if (food.nameKey === query && (food.brand ?? '').trim() === '') exact = true;
    const rank = matchRank(food.nameKey, query);
    if (rank >= 0) ranked.push({ food, rank });
  }
  ranked.sort(
    (a, b) =>
      a.rank - b.rank ||
      b.food.useCount - a.food.useCount ||
      time(b.food.lastUsedAt) - time(a.food.lastUsedAt) ||
      a.food.nameKey.localeCompare(b.food.nameKey),
  );
  return { results: ranked.slice(0, SEARCH_LIMIT).map((r) => r.food), showAddRow: !exact };
}

/** Live search over every live, non-hidden food. `undefined` foods (loading) → no results. */
export function useFoodSearch(text: string): FoodSearchResult {
  const { repos } = useServices();
  const foods = useLiveQuery(() => repos.foods.listAllLive(), [repos.foods]);
  return useMemo(() => searchFoods(foods ?? [], text), [foods, text]);
}
