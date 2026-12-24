// Recent and Favorites ★ chips (spec 004 AC2, AC9, AC28–AC30; UX §3.5): one tap adds the food with its last-used values.
import { useState } from 'react';
import type { Food } from '../../../domain/schemas/food';
import { useRecentFoods } from '../hooks/useRecentFoods';
import { mealStrings as s } from '../strings';
import { FoodChipMenu } from './FoodChipMenu';
import { chipClass, chipRowClass, fieldGroupClass, labelClass } from '../../../ui/classes';

/** Chips shown before "+ N more" (≈ two lines at 390 px). */
export const COLLAPSED_CHIPS = 6;

export interface RecentChipsProps {
  drinkMode: boolean;
  disabled: boolean;
  onPick(food: Food): void;
}

export function RecentChips({ drinkMode, disabled, onPick }: RecentChipsProps) {
  const { recent, favorites } = useRecentFoods({ drinkMode });
  return (
    <>
      <ChipGroup title={s.add.recent} foods={recent} disabled={disabled} onPick={onPick} />
      <ChipGroup title={s.add.favorites} foods={favorites} disabled={disabled} onPick={onPick} />
    </>
  );
}

function ChipGroup({
  title,
  foods,
  disabled,
  onPick,
}: {
  title: string;
  foods: Food[];
  disabled: boolean;
  onPick(food: Food): void;
}) {
  const [expanded, setExpanded] = useState(false);
  if (foods.length === 0) return null;
  const shown = expanded ? foods : foods.slice(0, COLLAPSED_CHIPS);
  const hidden = foods.length - shown.length;
  return (
    <section className={fieldGroupClass} aria-label={title}>
      <h2 className={labelClass}>{title}</h2>
      <ul className={chipRowClass}>
        {shown.map((food) => (
          <li key={food.id} className="flex max-w-full">
            <button type="button" className={`${chipClass()} min-w-0 rounded-e-none`} disabled={disabled} onClick={() => onPick(food)}>
              {food.name}
            </button>
            <FoodChipMenu food={food} />
          </li>
        ))}
        {hidden > 0 && (
          <li>
            <button type="button" className={chipClass()} onClick={() => setExpanded(true)}>
              {s.add.more(hidden)}
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}
