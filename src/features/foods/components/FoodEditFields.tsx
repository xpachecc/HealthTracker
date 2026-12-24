// Fields of the food edit form (spec 004 AC38; UX §6.11).
import { useId, type ReactNode } from 'react';
import { STAGE_CODES } from '../../../domain/reference/diet-stages';
import { FOOD_CATEGORY_CODES } from '../../../domain/reference/food-categories';
import { FOOD_TAG_CODES } from '../../../domain/reference/food-tags';
import { PREPARATION_CODES } from '../../../domain/reference/preparations';
import { QUANTITY_UNITS } from '../../../domain/reference/units';
import { isCountUnit } from '../../../domain/schemas/food';
import { stageShortLabel } from '../../diet-stages';
import { mealStrings } from '../../meals';
import { foodStrings as s } from '../strings';
import type { FoodEditErrors, FoodEditValues } from './food-edit-values';
import { cardClass, checkRowClass, chipClass, fieldClass, fieldErrorClass, fieldGroupClass, labelClass, metaClass, selectClass, wideOptionGridClass } from '../../../ui/classes';

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children(id: string, errorId: string): ReactNode;
}) {
  const id = useId();
  const errorId = useId();
  return (
    <div className={fieldGroupClass}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {children(id, errorId)}
      {error && (
        <p id={errorId} className={fieldErrorClass}>
          {error}
        </p>
      )}
    </div>
  );
}

const input = (value: string, onChange: (v: string) => void, error?: string) =>
  function render(id: string, errorId: string) {
    return (
      <input
        id={id}
        className={fieldClass}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  };

export interface FoodEditFieldsProps {
  values: FoodEditValues;
  errors: FoodEditErrors;
  change(next: Partial<FoodEditValues>): void;
  /** Shows "From built-in guide" (seed food whose stage still equals the seed value). */
  fromGuide: boolean;
}

export function FoodEditFields({ values: v, errors, change, fromGuide }: FoodEditFieldsProps) {
  const select = <T extends string>(
    value: T | '',
    options: readonly T[],
    label: (o: T) => string,
    onChange: (o: T | '') => void,
    withNone = true,
  ) =>
    function render(id: string) {
      return (
        <select
          id={id}
          className={selectClass}
          value={value}
          onChange={(e) => onChange((options.find((o) => o === e.target.value) ?? '') as T | '')}
        >
          {withNone && <option value="">{s.edit.notSet}</option>}
          {options.map((o) => (
            <option key={o} value={o}>
              {label(o)}
            </option>
          ))}
        </select>
      );
    };
  const toggleTag = (tag: (typeof FOOD_TAG_CODES)[number]) =>
    change({ tags: v.tags.includes(tag) ? v.tags.filter((t) => t !== tag) : [...v.tags, tag] });
  return (
    <div className={`${cardClass} flex flex-col gap-4`}>
      <Field label={s.edit.name} error={errors.name}>
        {input(v.name, (name) => change({ name }), errors.name)}
      </Field>
      <Field label={s.edit.brand}>{input(v.brand, (brand) => change({ brand }))}</Field>
      <Field label={s.edit.category}>
        {select(
          v.category,
          FOOD_CATEGORY_CODES,
          (c) => s.category[c],
          (category) => change({ category }),
        )}
      </Field>
      <div className={wideOptionGridClass} role="group" aria-label={s.edit.tags}>
        {FOOD_TAG_CODES.map((tag) => (
          <button
            key={tag}
            type="button"
            className={chipClass(v.tags.includes(tag))}
            aria-pressed={v.tags.includes(tag)}
            onClick={() => toggleTag(tag)}
          >
            {v.tags.includes(tag) && <span aria-hidden="true">✓</span>}
            {s.tag[tag]}
          </button>
        ))}
      </div>
      <Field label={s.edit.defaultUnit}>
        {select(
          v.defaultUnit,
          QUANTITY_UNITS,
          (u) => mealStrings.units.short[u],
          (unit) => unit !== '' && change({ defaultUnit: unit }),
          false,
        )}
      </Field>
      <Field label={s.edit.defaultQuantity} error={errors.defaultQuantity}>
        {input(v.defaultQuantity, (defaultQuantity) => change({ defaultQuantity }), errors.defaultQuantity)}
      </Field>
      <Field label={s.edit.defaultPreparation}>
        {select(
          v.defaultPreparation,
          PREPARATION_CODES,
          (p) => mealStrings.preparation[p],
          (defaultPreparation) => change({ defaultPreparation }),
        )}
      </Field>
      <Field label={s.edit.protein} error={errors.protein}>
        {input(v.protein, (protein) => change({ protein }), errors.protein)}
      </Field>
      <Field label={s.edit.fiber} error={errors.fiber}>
        {input(v.fiber, (fiber) => change({ fiber }), errors.fiber)}
      </Field>
      <label className={checkRowClass}>
        <input
          type="checkbox"
          checked={v.isFluidDefault}
          onChange={(e) => change({ isFluidDefault: e.target.checked })}
        />
        {s.edit.countsAsDrink}
      </label>
      {isCountUnit(v.defaultUnit) && (
        <Field label={s.edit.mlPerUnit} error={errors.mlPerUnit}>
          {input(v.mlPerUnit, (mlPerUnit) => change({ mlPerUnit }), errors.mlPerUnit)}
        </Field>
      )}
      <Field label={s.edit.introducedAt}>
        {select(v.earliestStage, STAGE_CODES, stageShortLabel, (earliestStage) => change({ earliestStage }))}
      </Field>
      {fromGuide && <p className={metaClass}>{s.edit.fromGuide}</p>}
    </div>
  );
}
