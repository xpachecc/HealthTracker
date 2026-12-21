// Meal suggestions for the reaction form (spec 005 AC2, AC3, AC39; B2). Live: re-runs when `observedAt`, the selection
// or `settings.reactionWindowMinutes` changes (the setting applies immediately). Selected meals outside the window
// (picked earlier, from "Earlier meal…" or `?meal=`) are returned separately so the form keeps them visible, marked
// "outside the usual window".
import { useLiveQuery } from 'dexie-react-hooks';
import { useServices } from '../../../app/providers';
import type { Meal } from '../../../domain/schemas/meal';

export interface MealSuggestions {
  /** `settings.reactionWindowMinutes` (default 360). */
  windowMinutes: number;
  /** Live meals with `observedAt − W ≤ eatenAt ≤ observedAt`, newest first. */
  suggestions: Meal[];
  /** Selected live meals not in `suggestions`, newest first. */
  selectedOutside: Meal[];
}

export function useMealSuggestions(
  observedAt: string,
  selectedMealIds: readonly string[],
): MealSuggestions | undefined {
  const { repos } = useServices();
  const selectedKey = selectedMealIds.join(',');
  return useLiveQuery(async () => {
    const { reactionWindowMinutes } = await repos.settings.get();
    const suggestions = await repos.meals.listSuggestions(observedAt, reactionWindowMinutes);
    const listed = new Set(suggestions.map((meal) => meal.id));
    const missing = selectedKey === '' ? [] : selectedKey.split(',').filter((id) => !listed.has(id));
    const selectedOutside = (await repos.meals.getMany(missing)).sort((a, b) => b.eatenAt.localeCompare(a.eatenAt));
    return { windowMinutes: reactionWindowMinutes, suggestions, selectedOutside };
  }, [repos, observedAt, selectedKey]);
}
