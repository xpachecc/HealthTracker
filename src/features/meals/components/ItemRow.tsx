// One item of the meal (spec 004 AC10–AC15; UX §6.4): a collapsed summary that expands to the item fields. A food just typed in
// opens expanded, so its preparation is easy to change; a refused Save expands the row, shows its error and focuses its preparation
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
import { buttonClass, cardClass, fieldErrorClass, iconButtonClass, metaClass } from '../../../ui/classes';
import { Icon } from '../../../ui/Icon';

export interface ItemRowProps {
  item: MealFormItem;
  /** Opens the details when the row first appears. */
  startOpen: boolean;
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
  startOpen,
  food,
  foodUsage,
  globalUsage,
  error,
  focusRequest,
  onChange,
  onRemove,
  notes,
}: ItemRowProps) {
  const [open, setExpanded] = useState(startOpen || item.preparation === undefined);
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
    <li data-slot="meal-item" className={`${cardClass} flex flex-col gap-2`}>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          className="flex min-h-target min-w-0 flex-1 flex-col items-start justify-center text-start"
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={() => setExpanded(!expanded)}
        >
          <span className="sr-only">{s.item.expandPrefix}</span>{' '}
          <span className="font-semibold">{item.foodName}</span> <span className={metaClass}>{summaryOf(item)}</span>
        </button>
        <button
          type="button"
          className={`${iconButtonClass} me-[-12px]`}
          aria-label={s.form.removeItem(item.foodName)}
          onClick={onRemove}
        >
          <Icon name="close" size={20} />
        </button>
      </div>
      {!expanded && error !== undefined && <p className={fieldErrorClass}>{error.message}</p>}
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
            <button type="button" className={buttonClass('secondary')} onClick={() => setExpanded(false)}>
              {s.item.done}
            </button>
          </>
        )}
      </div>
      {notes}
    </li>
  );
}
