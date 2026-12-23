// Expanded item fields (spec 004 AC10–AC13; UX §6.4): preparation, amount, unit, % eaten.
import type { Ref } from 'react';
import { stepFor, unitChips, type UnitUsage } from '../../../domain/meals/unit-chips';
import { PREPARATION_CODES, type Preparation } from '../../../domain/reference/preparations';
import type { QuantityUnit } from '../../../domain/reference/units';
import { MEAL_LIMITS } from '../../../domain/schemas/meal';
import { parseQuantity } from '../../../domain/units/convert';
import { PercentEatenPicker } from '../../../ui/PercentEatenPicker';
import { PrepPicker } from '../../../ui/PrepPicker';
import { QuantityInput } from '../../../ui/QuantityInput';
import { UnitPicker, type UnitOption } from '../../../ui/UnitPicker';
import type { MealFormItem } from '../hooks/useMealDraft';
import { mealStrings as s } from '../strings';
import type { ItemError } from './meal-form-state';
import { fieldGroupClass, labelClass } from '../../../ui/classes';

const UNIT_GROUPS: { key: keyof typeof s.units.groups; units: QuantityUnit[] }[] = [
  { key: 'volume', units: ['cup', 'tbsp', 'tsp', 'fl_oz', 'ml'] },
  { key: 'weight', units: ['oz', 'g'] },
  { key: 'count', units: ['piece', 'serving', 'bites', 'sips'] },
];
const QUICK = [0.25, 0.5, 1, 1.5, 2].map((value) => ({
  value,
  label: ['¼', '½', '1', '1½', '2'][[0.25, 0.5, 1, 1.5, 2].indexOf(value)] ?? '',
}));
const PERCENTS = [25, 50, 75, 100].map((value) => ({ value, label: s.item.percent[value] ?? '' }));
const unitOption = (unit: QuantityUnit): UnitOption<QuantityUnit> => ({
  value: unit,
  label: s.units.short[unit],
  spoken: s.units.spoken[unit],
});

export interface ItemFieldsProps {
  item: MealFormItem;
  onChange(item: MealFormItem): void;
  foodUsage: UnitUsage;
  globalUsage: UnitUsage;
  error?: ItemError;
  prepRef: Ref<HTMLButtonElement>;
}

export function ItemFields({ item, onChange, foodUsage, globalUsage, error, prepRef }: ItemFieldsProps) {
  const chips = unitChips(foodUsage, globalUsage);
  const shown = chips.includes(item.unit) ? chips : [item.unit, ...chips.slice(0, 3)];
  const setPreparation = (preparation: Preparation) => {
    const next: MealFormItem = { ...item, preparation };
    if (preparation !== 'other') delete next.preparationOther;
    onChange(next);
  };
  return (
    <div className="flex flex-col gap-4 py-2">
      <PrepPicker
        ref={prepRef}
        label={s.item.preparationLabel}
        options={PREPARATION_CODES.map((code) => ({ value: code, label: s.preparation[code] }))}
        value={item.preparation}
        onChange={setPreparation}
        error={error?.field === 'preparation' || error?.field === 'preparationOther' ? error.message : undefined}
        otherValue="other"
        otherLabel={s.item.otherLabel}
        otherText={item.preparationOther ?? ''}
        onOtherText={(text) => onChange({ ...item, preparationOther: text })}
        otherMaxLength={MEAL_LIMITS.preparationOther}
      />
      <QuantityInput
        label={s.item.amount}
        value={item.quantity}
        step={stepFor(item.unit)}
        parse={parseQuantity}
        onChange={(quantity, text) => {
          const next: MealFormItem = { ...item };
          if (quantity === null) next.quantityText = text;
          else {
            next.quantity = quantity;
            delete next.quantityText;
          }
          onChange(next);
        }}
        quickChips={QUICK}
        decreaseLabel={s.item.decrease}
        increaseLabel={s.item.increase}
        quickLabel={s.item.quickAmounts}
        max={MEAL_LIMITS.quantityMax}
        error={error?.field === 'quantity' ? error.message : undefined}
        invalidText={item.quantityText}
      />
      <UnitPicker
        label={s.item.unit}
        chips={shown.map(unitOption)}
        groups={UNIT_GROUPS.map((group) => ({ title: s.units.groups[group.key], units: group.units.map(unitOption) }))}
        value={item.unit}
        onChange={(unit) => onChange({ ...item, unit })}
        moreLabel={s.item.unitMore}
        closeLabel={s.item.close}
      />
      <div className={fieldGroupClass}>
        <span className={labelClass}>{s.item.percentLabel}</span>
        <PercentEatenPicker
          label={s.item.percentLabel}
          options={PERCENTS}
          value={item.percentEaten}
          onChange={(percentEaten) => {
            const next: MealFormItem = { ...item, percentEaten };
            if (percentEaten === undefined) delete next.percentEaten;
            onChange(next);
          }}
        />
      </div>
    </div>
  );
}
