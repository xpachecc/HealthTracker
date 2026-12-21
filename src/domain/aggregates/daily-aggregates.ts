// Derived daily numbers (spec 004 §B11, AC14, AC41–AC43; DATA_MODEL rule 9). Pure and never stored: meal count, fluid
// auto-sum and protein/fiber totals are recomputed from live meals on every read. Display rounding is separate.
import { toMl } from '../units/convert';
import type { LocalDateString } from '../schemas/common';
import type { Food } from '../schemas/food';
import type { Meal, MealItem } from '../schemas/meal';

export type FluidItem = Pick<MealItem, 'isFluid' | 'quantity' | 'unit' | 'mlPerUnit' | 'percentEaten'>;
export type AggregateFood = Pick<Food, 'defaultUnit' | 'proteinGPerUnit' | 'fiberGPerUnit'>;
export type AggregateMeal = Pick<Meal, 'id' | 'localDate' | 'mealType' | 'items' | 'deletedAt'>;

export interface ItemFluid {
  ml: number;
  /** A fluid item whose unit gives no volume (no `mlPerUnit`, or `g`/`oz` mass): shown as "not counted toward fluids". */
  notCounted: boolean;
}

const eatenFraction = (item: Pick<MealItem, 'percentEaten'>): number => (item.percentEaten ?? 100) / 100;

const isLive = (meal: Pick<Meal, 'deletedAt'>): boolean => meal.deletedAt === undefined;

/**
 * Fluid ml of one item: non-fluid → 0; volume units via `toMl`; else `quantity × mlPerUnit`; else 0 and `notCounted`.
 * Then × `(percentEaten ?? 100) / 100`.
 */
export function itemFluidMl(item: FluidItem): ItemFluid {
  if (!item.isFluid) return { ml: 0, notCounted: false };
  const volume = toMl(item.quantity, item.unit);
  if (volume !== null) return { ml: volume * eatenFraction(item), notCounted: false };
  if (item.mlPerUnit !== undefined)
    return { ml: item.quantity * item.mlPerUnit * eatenFraction(item), notCounted: false };
  return { ml: 0, notCounted: true };
}

function liveMealsOn<T extends AggregateMeal>(meals: readonly T[], localDate: LocalDateString): T[] {
  return meals.filter((meal) => isLive(meal) && meal.localDate === localDate);
}

/** Live meals on `localDate` that aren't drinks and have ≥ 1 item with `percentEaten` absent or > 0. Snacks count. */
export function mealsCount(meals: readonly AggregateMeal[], localDate: LocalDateString): number {
  return liveMealsOn(meals, localDate).filter(
    (meal) =>
      meal.mealType !== 'drink' && meal.items.some((item) => item.percentEaten === undefined || item.percentEaten > 0),
  ).length;
}

export interface FluidSum {
  ml: number;
  /** N in "from N drinks": fluid items contributing > 0 ml. */
  contributingItems: number;
  notCountedItems: { mealId: string; itemId: string }[];
}

/** Σ item fluid ml over live meals of `localDate` (all meal types). */
export function fluidAutoMl(meals: readonly AggregateMeal[], localDate: LocalDateString): FluidSum {
  const sum: FluidSum = { ml: 0, contributingItems: 0, notCountedItems: [] };
  for (const meal of liveMealsOn(meals, localDate)) {
    for (const item of meal.items) {
      const fluid = itemFluidMl(item);
      sum.ml += fluid.ml;
      if (fluid.ml > 0) sum.contributingItems += 1;
      if (fluid.notCounted) sum.notCountedItems.push({ mealId: meal.id, itemId: item.id });
    }
  }
  return sum;
}

type Nutrient = 'protein' | 'fiber';

/**
 * Σ per item `(manual ?? derived) × eaten fraction`; derived = `food.<nutrient>GPerUnit × quantity` only when
 * `item.unit === food.defaultUnit`, else 0.
 */
export function nutrientG(
  meals: readonly AggregateMeal[],
  localDate: LocalDateString,
  foodsById: ReadonlyMap<string, AggregateFood>,
  nutrient: Nutrient,
): number {
  let total = 0;
  for (const meal of liveMealsOn(meals, localDate)) {
    for (const item of meal.items) total += itemNutrientG(item, foodsById.get(item.foodId), nutrient);
  }
  return total;
}

/** One item's eaten grams: `(manual ?? derived) × eaten fraction` (the per-item term of `nutrientG`). */
export function itemNutrientG(
  item: Pick<MealItem, 'unit' | 'quantity' | 'proteinG' | 'fiberG' | 'percentEaten'>,
  food: AggregateFood | undefined,
  nutrient: Nutrient,
): number {
  const manual = nutrient === 'protein' ? item.proteinG : item.fiberG;
  return (manual ?? derivedNutrientG(item, food, nutrient)) * eatenFraction(item);
}

/** Value derived from the food (placeholder "≈ 12 g from your saved food"); 0 when units differ or nothing is set. */
export function derivedNutrientG(
  item: Pick<MealItem, 'unit' | 'quantity'>,
  food: AggregateFood | undefined,
  nutrient: Nutrient,
): number {
  if (food === undefined || item.unit !== food.defaultUnit) return 0;
  const perUnit = nutrient === 'protein' ? food.proteinGPerUnit : food.fiberGPerUnit;
  return (perUnit ?? 0) * item.quantity;
}

export interface DailyAggregate {
  localDate: LocalDateString;
  mealsCount: number;
  fluidAutoMl: number;
  fluidContributingItems: number;
  fluidNotCountedItems: { mealId: string; itemId: string }[];
  /** Effective daily fluids = `DailyHealth.fluidMlOverride ?? fluidAutoMl` (spec 006). */
  fluidMl: number;
  proteinG: number;
  fiberG: number;
}

/**
 * Effective daily fluids (spec 006 B6, DATA_MODEL §3.9): the live check-in's `fluidMlOverride` when set, else the
 * auto-sum. A soft-deleted check-in has no override. The auto-sum itself is never stored.
 */
export function effectiveFluidMl(
  auto: number,
  row: { fluidMlOverride?: number; deletedAt?: string } | undefined,
): number {
  return (row !== undefined && isLive(row) ? row.fluidMlOverride : undefined) ?? auto;
}

export function buildDailyAggregate(
  localDate: LocalDateString,
  meals: readonly AggregateMeal[],
  foodsById: ReadonlyMap<string, AggregateFood>,
  dailyHealth?: { fluidMlOverride?: number; deletedAt?: string },
): DailyAggregate {
  const fluids = fluidAutoMl(meals, localDate);
  return {
    localDate,
    mealsCount: mealsCount(meals, localDate),
    fluidAutoMl: fluids.ml,
    fluidContributingItems: fluids.contributingItems,
    fluidNotCountedItems: fluids.notCountedItems,
    fluidMl: effectiveFluidMl(fluids.ml, dailyHealth),
    proteinG: nutrientG(meals, localDate, foodsById, 'protein'),
    fiberG: nutrientG(meals, localDate, foodsById, 'fiber'),
  };
}

const ML_PER_FL_OZ = 29.5735;

/** Display only: ml rounded to the nearest 10 ml. */
export function displayMl(ml: number): number {
  return Math.round(ml / 10) * 10;
}

/** Display only: ml shown in fl oz, rounded to the nearest 0.5 fl oz. */
export function displayFlOz(ml: number): number {
  return Math.round((ml / ML_PER_FL_OZ) * 2) / 2;
}
