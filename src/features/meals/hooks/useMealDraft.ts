// Meal form draft (spec 004 AC44, spec 001 drafts): `form:meal-new` for a new meal, `form:meal-edit:<mealId>` for an
// edit. Holds the whole form state so Continue restores every field.
import type { MealDraftItem } from '../../../application/meals/meal-service';
import type { MealType } from '../../../domain/schemas/meal';
import { useDraft, type UseDraftResult } from '../../_shared';

export const NEW_MEAL_DRAFT_ID = 'form:meal-new';
export const editMealDraftId = (mealId: string) => `form:meal-edit:${mealId}`;

/** One item row as the form holds it (`preparation` may still be unset; quantity text as typed). */
export interface MealFormItem extends Omit<MealDraftItem, 'preparation' | 'id'> {
  id: string;
  preparation?: MealDraftItem['preparation'];
  /** Typed quantity text while it doesn't parse (AC13). */
  quantityText?: string;
}

export interface MealFormState {
  eatenAt: string;
  mealType: MealType;
  /** Once the user picks a type it never re-defaults on time changes (§B1). */
  mealTypeTouched: boolean;
  drinkMode: boolean;
  notes?: string;
  items: MealFormItem[];
}

export function useMealDraft(mealId?: string): UseDraftResult<MealFormState> {
  return useDraft<MealFormState>(mealId === undefined ? NEW_MEAL_DRAFT_ID : editMealDraftId(mealId));
}
