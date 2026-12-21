// One item of the meal (spec 004 AC10–AC15; UX §6.4): a collapsed summary that expands to the item fields. A new food
// without a preparation opens expanded; a refused Save expands the row, shows its error and focuses its preparation
// chips (AC12).
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { UnitUsage } from '../../../domain/meals/unit-chips';
import type { Food } from '../../../domain/schemas/food';
import type { MealFormItem } from '../hooks/useMealDraft';
import { mealStrings as s } from '../strings';
import { formatAmount } from './format';
import { ItemFields } from './ItemFields';
import { ItemMoreDetails } from './ItemMoreDetails';
import type { ItemError } from './meal-form-state';

export interface ItemRowProps {
  item: MealFormItem;
  food: Food | undefined;
  foodUsage: UnitUsage;
  globalUsage: UnitUsage;
  /** The item's first problem, shown only after a refused Save. */
  error?: ItemError;
  /** Increments on each refused Save that names this item: expand and focus its preparation chips. */
  focusRequest: number;
  onChange(item: MealFormItem): void;
  onRemove(): void;
  /** Inline notes under the item (D5). */
  notes?: ReactNode;
}

export function summaryOf(item: MealFormItem): string {
  const prep = item.preparation === undefined ? s.item.noPreparation : s.preparation[item.preparation];
  const percent = item.percentEaten === undefined ? undefined : s.item.percent[item.percentEaten];
  return [prep, formatAmount(item.quantity, item.unit), percent === undefined ? undefined : s.item.eaten(percent)]
    .filter((part) => part !== undefined)
    .join(' · ');
}

export function ItemRow({
  item,
  food,
  foodUsage,
  globalUsage,
  error,
  focusRequest,
  onChange,
  onRemove,
  notes,
}: ItemRowProps) {
  const [open, setExpanded] = useState(item.preparation === undefined);
  const prepRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  // A refused Save that names this row keeps it open until the problem is fixed.
  const expanded = open || (focusRequest > 0 && error !== undefined);

  useEffect(() => {
    if (focusRequest === 0 || error === undefined) return;
    prepRef.current?.focus();
    // Only a new refused Save moves focus again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest]);

  return (
    <li className="meal-item meal-item--row">
      <div className="meal-item__head">
        <button
          type="button"
          className="meal-item__toggle"
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={() => setExpanded(!expanded)}
        >
          <span className="ui-visually-hidden">{s.item.expandPrefix}</span>{' '}
          <span className="meal-item__name">{item.foodName}</span> <span className="t-meta">{summaryOf(item)}</span>
        </button>
        <button
          type="button"
          className="ui-button ui-button--text"
          aria-label={s.form.removeItem(item.foodName)}
          onClick={onRemove}
        >
          ✕
        </button>
      </div>
      {!expanded && error !== undefined && <p className="ui-field-error">{error.message}</p>}
      <div id={panelId} hidden={!expanded}>
        {expanded && (
          <>
            <ItemFields
              item={item}
              onChange={onChange}
              foodUsage={foodUsage}
              globalUsage={globalUsage}
              error={error}
              prepRef={prepRef}
            />
            <ItemMoreDetails item={item} food={food} onChange={onChange} />
            <button type="button" className="ui-button ui-button--secondary" onClick={() => setExpanded(false)}>
              {s.item.done}
            </button>
          </>
        )}
      </div>
      {notes}
    </li>
  );
}
