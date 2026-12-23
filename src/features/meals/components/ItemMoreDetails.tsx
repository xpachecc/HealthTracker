// "More details" of an item (spec 004 AC10, AC14, AC29): brand, protein g, fiber g, counts toward fluids, favorite.
// Protein/fiber show the value derived from the saved food as a placeholder only; nothing is stored unless typed.
import { useId } from 'react';
import { useServices } from '../../../app/providers';
import { derivedNutrientG } from '../../../domain/aggregates/daily-aggregates';
import type { Food } from '../../../domain/schemas/food';
import { Disclosure } from '../../../ui/Disclosure';
import type { MealFormItem } from '../hooks/useMealDraft';
import { mealStrings as s } from '../strings';
import { formatQuantity } from './format';
import { checkRowClass, fieldClass, flushTextButtonClass, labelClass } from '../../../ui/classes';

export interface ItemMoreDetailsProps {
  item: MealFormItem;
  food: Food | undefined;
  onChange(item: MealFormItem): void;
}

function gramsOrUndefined(text: string): number | undefined {
  if (text.trim() === '') return undefined;
  const value = Number(text);
  return Number.isFinite(value) && value >= 0 ? value : undefined;
}

export function ItemMoreDetails({ item, food, onChange }: ItemMoreDetailsProps) {
  const { services } = useServices();
  const ids = { brand: useId(), protein: useId(), fiber: useId(), fluid: useId() };
  const placeholder = (nutrient: 'protein' | 'fiber') => {
    const grams = derivedNutrientG(item, food, nutrient);
    return grams > 0 ? s.item.fromSavedFood(formatQuantity(grams)) : undefined;
  };
  const setOptional = (key: 'brand' | 'proteinG' | 'fiberG', value: string | number | undefined) => {
    const next: Record<string, unknown> = { ...item, [key]: value };
    if (value === undefined || value === '') delete next[key];
    onChange(next as unknown as MealFormItem);
  };
  return (
    <Disclosure summary={s.item.moreDetails}>
      <div className="flex flex-col gap-2 py-2">
        <label htmlFor={ids.brand} className={labelClass}>
          {s.item.brand}
        </label>
        <input
          id={ids.brand}
          className={fieldClass}
          maxLength={80}
          value={item.brand ?? ''}
          onChange={(e) => setOptional('brand', e.target.value)}
        />
        <label htmlFor={ids.protein} className={labelClass}>
          {s.item.protein}
        </label>
        <input
          id={ids.protein}
          className={fieldClass}
          inputMode="decimal"
          placeholder={placeholder('protein')}
          value={item.proteinG ?? ''}
          onChange={(e) => setOptional('proteinG', gramsOrUndefined(e.target.value))}
        />
        <label htmlFor={ids.fiber} className={labelClass}>
          {s.item.fiber}
        </label>
        <input
          id={ids.fiber}
          className={fieldClass}
          inputMode="decimal"
          placeholder={placeholder('fiber')}
          value={item.fiberG ?? ''}
          onChange={(e) => setOptional('fiberG', gramsOrUndefined(e.target.value))}
        />
        <label htmlFor={ids.fluid} className={checkRowClass}>
          <input
            id={ids.fluid}
            type="checkbox"
            checked={item.isFluid}
            onChange={(e) => onChange({ ...item, isFluid: e.target.checked })}
          />
          {s.item.countsFluid}
        </label>
        {food !== undefined && food.deletedAt === undefined && (
          <button
            type="button"
            className={flushTextButtonClass}
            aria-pressed={food.isFavorite}
            onClick={() => void services.foods.setFavorite(food.id, !food.isFavorite).catch(() => undefined)}
          >
            {food.isFavorite ? s.item.removeFavorite : s.item.addFavorite}
          </button>
        )}
      </div>
    </Disclosure>
  );
}
