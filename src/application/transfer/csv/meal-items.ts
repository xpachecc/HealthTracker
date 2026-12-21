// `meal_items.csv` (spec 007 AC11): one row per item of each live meal, the meal's columns repeated, plus derived
// `fluid_ml` (spec 004 `itemFluidMl`), `protein_g_eaten` / `fiber_g_eaten` (spec 004 per-item nutrient term) and
// `stage_at_meal` (spec 003 `stageAt` over the current history).
import { itemFluidMl, itemNutrientG } from '../../../domain/aggregates/daily-aggregates';
import { stageAt } from '../../../domain/diet/stage-at';
import type { Meal, MealItem } from '../../../domain/schemas/meal';
import { code, col, instant, liveRows, type CsvFileDef } from './columns';

export interface MealItemCsvRow {
  meal: Meal;
  item: MealItem;
  tz: string;
  fluidMl: number;
  proteinGEaten: number;
  fiberGEaten: number;
  stageAtMeal?: string;
}

export const mealItemsCsv: CsvFileDef<MealItemCsvRow> = {
  file: 'meal_items.csv',
  columns: [
    col('meal_id', (r) => r.meal.id),
    col('item_id', (r) => r.item.id),
    col('created_at_utc', (r) => r.meal.createdAt),
    col('updated_at_utc', (r) => r.meal.updatedAt),
    ...instant<MealItemCsvRow>('eaten_at', (r) => r.meal.eatenAt),
    col('tz', (r) => r.tz),
    col('local_date', (r) => r.meal.localDate),
    ...code<MealItemCsvRow>('meal_type', 'mealType', (r) => r.meal.mealType),
    col('food_id', (r) => r.item.foodId),
    col('food_name', (r) => r.item.foodName),
    col('brand', (r) => r.item.brand),
    ...code<MealItemCsvRow>('preparation', 'preparation', (r) => r.item.preparation),
    col('preparation_other', (r) => r.item.preparationOther),
    col('quantity', (r) => r.item.quantity),
    ...code<MealItemCsvRow>('unit', 'unit', (r) => r.item.unit),
    col('percent_eaten', (r) => r.item.percentEaten),
    col('protein_g', (r) => r.item.proteinG),
    col('fiber_g', (r) => r.item.fiberG),
    col('is_fluid', (r) => r.item.isFluid),
    col('ml_per_unit', (r) => r.item.mlPerUnit),
    col('fluid_ml', (r) => r.fluidMl),
    col('protein_g_eaten', (r) => r.proteinGEaten),
    col('fiber_g_eaten', (r) => r.fiberGEaten),
    ...code<MealItemCsvRow>('stage_at_meal', 'dietStage', (r) => r.stageAtMeal),
    col('meal_notes', (r) => r.meal.notes),
  ],
  rows: ({ tables }) => {
    const foodsById = new Map(tables.foods.map((food) => [food.id, food]));
    return liveRows(tables.meals)
      .sort((a, b) => Date.parse(a.eatenAt) - Date.parse(b.eatenAt))
      .flatMap((meal) => {
        const stageAtMeal = stageAt(tables.dietStageEntries, meal.eatenAt)?.stageCode;
        return meal.items.map((item) => {
          const food = foodsById.get(item.foodId);
          const row: MealItemCsvRow = {
            meal,
            item,
            tz: meal.tz,
            fluidMl: itemFluidMl(item).ml,
            proteinGEaten: itemNutrientG(item, food, 'protein'),
            fiberGEaten: itemNutrientG(item, food, 'fiber'),
          };
          if (stageAtMeal !== undefined) row.stageAtMeal = stageAtMeal;
          return row;
        });
      });
  },
};
