// Meal form header (spec 004 AC1, AC9; UX §6.4): meal type select and time.
import { useId } from 'react';
import { useServices } from '../../../app/providers';
import { MEAL_TYPES, type MealType } from '../../../domain/schemas/meal';
import { DateTimeField } from '../../../ui/DateTimeField';
import { mealStrings as s } from '../strings';
import { cardClass, fieldGroupClass, labelClass, selectClass } from '../../../ui/classes';

export interface MealFormHeaderProps {
  mealType: MealType;
  eatenAt: string;
  onMealType(type: MealType): void;
  onEatenAt(value: Date): void;
}

export function MealFormHeader({ mealType, eatenAt, onMealType, onEatenAt }: MealFormHeaderProps) {
  const { clock, env } = useServices();
  const selectId = useId();
  return (
    <div className={`${cardClass} flex flex-col gap-4`}>
      <div className={fieldGroupClass}>
        <label htmlFor={selectId} className={labelClass}>
          {s.form.mealTypeLabel}
        </label>
        <select
          id={selectId}
          className={selectClass}
          value={mealType}
          onChange={(event) => onMealType(MEAL_TYPES.find((t) => t === event.target.value) ?? mealType)}
        >
          {MEAL_TYPES.map((type) => (
            <option key={type} value={type}>
              {s.mealType[type]}
            </option>
          ))}
        </select>
      </div>
      <DateTimeField
        label={s.form.timeLabel}
        value={new Date(eatenAt)}
        onChange={onEatenAt}
        now={clock.now()}
        timeZone={clock.tz()}
        locale={env.locale}
        withTime
      />
    </div>
  );
}
