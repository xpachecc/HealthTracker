// Adds one item to the form from a catalog food (last-used values, §B3) or from typed text (a new food, AC5).
import { useCallback, useState } from 'react';
import { useServices } from '../../../app/providers';
import { FALLBACK_PREPARATION, itemDefaults } from '../../../domain/meals/item-defaults';
import type { Food } from '../../../domain/schemas/food';
import { MEAL_LIMITS, type MealItem } from '../../../domain/schemas/meal';
import { useAnnounce } from '../../../ui/LiveRegion';
import type { MealFormItem, MealFormState } from '../hooks/useMealDraft';
import { mealStrings as s } from '../strings';

export type FormUpdate = (fn: (form: MealFormState) => MealFormState) => void;

/** The most recent live item of `foodId` (max `eatenAt`), if any. */
function lastItemOf(meals: { eatenAt: string; items: MealItem[] }[], foodId: string): MealItem | undefined {
  const latest = [...meals].sort((a, b) => Date.parse(b.eatenAt) - Date.parse(a.eatenAt))[0];
  return latest?.items.filter((item) => item.foodId === foodId).at(-1);
}

export function useAddFood(update: FormUpdate, drinkMode: boolean) {
  const { repos, ids } = useServices();
  const announce = useAnnounce();
  /** The food typed last: its row opens, so its preparation is easy to change. */
  const [newItemId, setNewItemId] = useState<string>();

  const append = useCallback(
    (item: MealFormItem) => {
      update((form) => {
        if (form.items.length >= MEAL_LIMITS.maxItems) return form;
        const next = { ...form, items: [...form.items, item] };
        announce(s.add.added(item.foodName, next.items.length));
        return next;
      });
    },
    [update, announce],
  );

  const addFood = useCallback(
    async (food: Food) => {
      const last = lastItemOf(await repos.meals.listByFood(food.id), food.id);
      const defaults = itemDefaults(food, last, { drinkMode });
      append({ id: ids.uuid(), foodId: food.id, foodName: food.name, ...defaults });
    },
    [repos.meals, ids, drinkMode, append],
  );

  /** A typed name with no catalog food: "As is" until the user changes it, 1 serving (fl oz in drink mode). */
  const addNew = useCallback(
    (name: string) => {
      const id = ids.uuid();
      setNewItemId(id);
      append({
        id,
        foodName: name.trim(),
        preparation: FALLBACK_PREPARATION,
        quantity: 1,
        unit: drinkMode ? 'fl_oz' : 'serving',
        isFluid: drinkMode,
      });
    },
    [ids, drinkMode, append],
  );

  return { addFood, addNew, newItemId };
}
