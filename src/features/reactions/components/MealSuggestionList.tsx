// "After which meal?" (spec 005 AC2, AC3, AC6, AC9; UX §6.5): suggestion cards newest first, none pre-selected,
// multi-select; selected meals outside the window stay listed and marked; empty-window line; "Earlier meal…" and
// "Not food-related".
import { useServices } from '../../../app/providers';
import { relativeAgoLabel } from '../../../domain/reactions/onset';
import type { Meal } from '../../../domain/schemas/meal';
import { mealStrings } from '../../meals';
import type { MealSuggestions } from '../hooks/useMealSuggestions';
import { reactionStrings as s } from '../strings';
import { NotFoodRelatedChip } from './NotFoodRelatedChip';

export interface MealSuggestionListProps {
  observedAt: string;
  data: MealSuggestions;
  selectedMealIds: readonly string[];
  notFoodRelated: boolean;
  onToggleMeal(mealId: string): void;
  onToggleNotFoodRelated(): void;
  onEarlierMeal(): void;
}

export function MealSuggestionList(props: MealSuggestionListProps) {
  const { data, selectedMealIds, notFoodRelated } = props;
  return (
    <fieldset className="reaction-form__meals">
      <legend className="t-label">
        {s.form.mealsHeading} <span className="t-meta">{s.form.chooseAny}</span>
      </legend>
      {data.suggestions.length === 0 && (
        <p className="t-meta">{s.form.noMealsInWindow(Math.round(data.windowMinutes / 60))}</p>
      )}
      <ul className="reaction-meals">
        {data.suggestions.map((meal) => (
          <MealCard key={meal.id} meal={meal} {...props} checked={selectedMealIds.includes(meal.id)} />
        ))}
        {data.selectedOutside.map((meal) => (
          <MealCard key={meal.id} meal={meal} {...props} checked outside />
        ))}
      </ul>
      <div className="reaction-form__chips">
        <button type="button" className="ui-chip" onClick={props.onEarlierMeal}>
          {s.form.earlierMeal}
        </button>
        <NotFoodRelatedChip pressed={notFoodRelated} onToggle={props.onToggleNotFoodRelated} />
      </div>
    </fieldset>
  );
}

function MealCard({
  meal,
  observedAt,
  checked,
  outside = false,
  onToggleMeal,
}: MealSuggestionListProps & { meal: Meal; checked: boolean; outside?: boolean }) {
  const { env } = useServices();
  const time = new Intl.DateTimeFormat(env.locale, { timeZone: meal.tz, hour: 'numeric', minute: '2-digit' }).format(
    new Date(meal.eatenAt),
  );
  const title = s.form.mealCard(mealStrings.mealType[meal.mealType], time, relativeAgoLabel(meal.eatenAt, observedAt));
  return (
    <li className="reaction-meal">
      <label className="reaction-meal__card">
        <input type="checkbox" checked={checked} onChange={() => onToggleMeal(meal.id)} />
        <span className="reaction-meal__text">
          <span className="reaction-meal__title">{title}</span>
          <span className="t-meta">{meal.items.map((item) => item.foodName).join(', ')}</span>
          {outside && <span className="t-meta">{s.form.outsideWindow}</span>}
        </span>
      </label>
    </li>
  );
}
