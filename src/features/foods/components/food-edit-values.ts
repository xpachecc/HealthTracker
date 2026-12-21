// Food edit form values ⇄ `FoodEdit` patch (spec 004 AC38). Pure.
import type { FoodEdit } from '../../../application/foods/food-service';
import type { StageCode } from '../../../domain/reference/diet-stages';
import type { FoodCategory } from '../../../domain/reference/food-categories';
import type { FoodTag } from '../../../domain/reference/food-tags';
import type { Preparation } from '../../../domain/reference/preparations';
import type { QuantityUnit } from '../../../domain/reference/units';
import { isCountUnit, type Food } from '../../../domain/schemas/food';
import { parseQuantity } from '../../../domain/units/convert';
import { foodStrings as s } from '../strings';

export interface FoodEditValues {
  name: string;
  brand: string;
  category: FoodCategory | '';
  tags: FoodTag[];
  defaultUnit: QuantityUnit;
  defaultQuantity: string;
  defaultPreparation: Preparation | '';
  protein: string;
  fiber: string;
  isFluidDefault: boolean;
  mlPerUnit: string;
  earliestStage: StageCode | '';
}

const text = (n: number | undefined) => (n === undefined ? '' : String(n));

export function valuesFrom(food: Food): FoodEditValues {
  return {
    name: food.name,
    brand: food.brand ?? '',
    category: food.category ?? '',
    tags: food.tags,
    defaultUnit: food.defaultUnit,
    defaultQuantity: text(food.defaultQuantity),
    defaultPreparation: food.defaultPreparation ?? '',
    protein: text(food.proteinGPerUnit),
    fiber: text(food.fiberGPerUnit),
    isFluidDefault: food.isFluidDefault,
    mlPerUnit: text(food.mlPerUnit),
    earliestStage: food.earliestStage ?? '',
  };
}

export type FoodEditErrors = Partial<Record<'name' | 'defaultQuantity' | 'protein' | 'fiber' | 'mlPerUnit', string>>;

const grams = (value: string) => (value.trim() === '' ? null : Number(value));
const gramsValid = (value: string) => value.trim() === '' || (Number.isFinite(Number(value)) && Number(value) >= 0);

export function editErrors(v: FoodEditValues): FoodEditErrors {
  const errors: FoodEditErrors = {};
  if (v.name.trim() === '') errors.name = s.edit.nameRequired;
  if (v.defaultQuantity.trim() !== '' && parseQuantity(v.defaultQuantity) === null)
    errors.defaultQuantity = s.edit.invalidQuantity;
  if (!gramsValid(v.protein)) errors.protein = s.edit.invalidNumber;
  if (!gramsValid(v.fiber)) errors.fiber = s.edit.invalidNumber;
  const ml = Number(v.mlPerUnit);
  if (isCountUnit(v.defaultUnit) && v.mlPerUnit.trim() !== '' && !(Number.isFinite(ml) && ml > 0 && ml <= 2000))
    errors.mlPerUnit = s.edit.invalidMl;
  return errors;
}

/** Empty optional fields clear the stored value; "Volume per unit" is cleared for a non-count default unit. */
export function toPatch(v: FoodEditValues): FoodEdit {
  return {
    name: v.name.trim(),
    brand: v.brand.trim() === '' ? null : v.brand.trim(),
    category: v.category === '' ? null : v.category,
    tags: v.tags,
    defaultUnit: v.defaultUnit,
    defaultQuantity: v.defaultQuantity.trim() === '' ? null : parseQuantity(v.defaultQuantity),
    defaultPreparation: v.defaultPreparation === '' ? null : v.defaultPreparation,
    proteinGPerUnit: grams(v.protein),
    fiberGPerUnit: grams(v.fiber),
    isFluidDefault: v.isFluidDefault,
    mlPerUnit: isCountUnit(v.defaultUnit) && v.mlPerUnit.trim() !== '' ? Number(v.mlPerUnit) : null,
    earliestStage: v.earliestStage === '' ? null : v.earliestStage,
  };
}
