// `foods.csv` (spec 007 §Data "CSV files"): one row per live food, with `times_eaten` (exposures, spec 004 B10) and
// `is_builtin` (seed row).
import { exposureCounts } from '../../../domain/correlation/exposures';
import type { Food } from '../../../domain/schemas/food';
import { baseColumns, code, col, list, liveRows, type CsvFileDef } from './columns';

export type FoodCsvRow = Food & { timesEaten: number };

export const foodsCsv: CsvFileDef<FoodCsvRow> = {
  file: 'foods.csv',
  columns: [
    ...baseColumns<FoodCsvRow>(),
    col('name', (r) => r.name),
    col('brand', (r) => r.brand),
    ...code<FoodCsvRow>('category', 'foodCategory', (r) => r.category),
    list('tags', (r) => r.tags),
    col('default_unit', (r) => r.defaultUnit),
    col('default_quantity', (r) => r.defaultQuantity),
    col('default_preparation', (r) => r.defaultPreparation),
    col('is_fluid_default', (r) => r.isFluidDefault),
    col('ml_per_unit', (r) => r.mlPerUnit),
    ...code<FoodCsvRow>('earliest_stage', 'dietStage', (r) => r.earliestStage),
    col('protein_g_per_unit', (r) => r.proteinGPerUnit),
    col('fiber_g_per_unit', (r) => r.fiberGPerUnit),
    ...code<FoodCsvRow>('tolerance', 'tolerance', (r) => r.tolerance),
    col('tolerance_updated_at_utc', (r) => r.toleranceUpdatedAt),
    col('is_favorite', (r) => r.isFavorite),
    col('hidden', (r) => r.hiddenAt !== undefined),
    col('times_eaten', (r) => r.timesEaten),
    col('is_builtin', (r) => r.seedKey !== undefined),
  ],
  rows: ({ tables }) => {
    const counts = exposureCounts(tables.meals);
    return liveRows(tables.foods).map((food) => ({ ...food, timesEaten: counts.get(food.id) ?? 0 }));
  },
};
