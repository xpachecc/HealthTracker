// "After which meal?" with the "Earlier meal…" picker and the "+ Log that meal" detour (spec 005 AC2–AC9).
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { openMealFormReturning } from '../../meals';
import type { MealSuggestions } from '../hooks/useMealSuggestions';
import type { ReactionFormState } from '../hooks/useReactionDraft';
import { EarlierMealSheet } from './EarlierMealSheet';
import { MealSuggestionList } from './MealSuggestionList';
import { addMeals, toggleMeal, toggleNotFoodRelated } from './reaction-form-state';

export interface MealLinkSectionProps {
  form: ReactionFormState;
  meals: MealSuggestions;
  change(next: ReactionFormState): void;
  /** Writes the draft before leaving for the meal form. */
  keepDraft(): void;
  /** The form's own route, returned to after the meal is saved. */
  returnPath: string;
  /** The Journal day this form was opened from (spec 016). */
  day?: string;
}

export function MealLinkSection({ form, meals, change, keepDraft, returnPath, day }: MealLinkSectionProps) {
  const navigate = useNavigate();
  const [earlierOpen, setEarlierOpen] = useState(false);
  return (
    <>
      <MealSuggestionList
        observedAt={form.observedAt}
        data={meals}
        selectedMealIds={form.mealIds}
        notFoodRelated={form.notFoodRelated}
        onToggleMeal={(mealId) => change(toggleMeal(form, mealId))}
        onToggleNotFoodRelated={() => change(toggleNotFoodRelated(form))}
        onEarlierMeal={() => setEarlierOpen(true)}
      />
      <EarlierMealSheet
        open={earlierOpen}
        before={new Date(Date.parse(form.observedAt) - meals.windowMinutes * 60_000).toISOString()}
        onAdd={(mealIds) => {
          setEarlierOpen(false);
          change(addMeals(form, mealIds));
        }}
        onLogMeal={() => {
          // Keep everything entered so far (AC4): the draft is restored when the meal form returns.
          keepDraft();
          openMealFormReturning(navigate, returnPath, day);
        }}
        onClose={() => setEarlierOpen(false)}
      />
    </>
  );
}
