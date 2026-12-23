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
import { cardClass, chipClass, fieldGroupClass, labelClass, listClass, metaClass, wideOptionGridClass } from '../../../ui/classes';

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
    <fieldset className={fieldGroupClass}>
      <legend className={labelClass}>
        {s.form.mealsHeading} <span className={metaClass}>{s.form.chooseAny}</span>
      </legend>
      {data.suggestions.length === 0 && (
        <p className={metaClass}>{s.form.noMealsInWindow(Math.round(data.windowMinutes / 60))}</p>
      )}
      <ul className={listClass}>
        {data.suggestions.map((meal) => (
          <MealCard key={meal.id} meal={meal} {...props} checked={selectedMealIds.includes(meal.id)} />
        ))}
        {data.selectedOutside.map((meal) => (
          <MealCard key={meal.id} meal={meal} {...props} checked outside />
        ))}
      </ul>
      <div className={wideOptionGridClass}>
        <button type="button" className={chipClass()} onClick={props.onEarlierMeal}>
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
    <li className="min-w-0">
      <label className={`${cardClass} flex cursor-pointer items-start gap-3`}>
        <input type="checkbox" checked={checked} onChange={() => onToggleMeal(meal.id)} />
        <span className="flex min-w-0 flex-col gap-1">
          <span className="font-semibold">{title}</span>
          <span className={metaClass}>{meal.items.map((item) => item.foodName).join(', ')}</span>
          {outside && <span className={metaClass}>{s.form.outsideWindow}</span>}
        </span>
      </label>
    </li>
  );
}
