// `daily_health.csv` (spec 007 §Data, spec 006 "Export / import impact"): one row per live date with each field and the
// derived `fluid_ml_auto`, `fluid_ml_effective`, `meals_count` (spec 004/006 aggregates), `weight_kg` and
// `temperature_c` (`domain/units/convert.ts`).
import {
  effectiveFluidMl,
  fluidAutoMl,
  mealsCount,
  type AggregateMeal,
} from '../../../domain/aggregates/daily-aggregates';
import type { DailyHealth } from '../../../domain/schemas/daily-health';
import { toCelsius, toKg } from '../../../domain/units/convert';
import { baseColumns, code, col, liveRows, type CsvFileDef } from './columns';

export type DailyHealthCsvRow = DailyHealth & { fluidMlAuto: number; fluidMlEffective: number; mealsCount: number };

export const dailyHealthCsv: CsvFileDef<DailyHealthCsvRow> = {
  file: 'daily_health.csv',
  columns: [
    ...baseColumns<DailyHealthCsvRow>(),
    col('local_date', (r) => r.localDate),
    col('overall', (r) => r.overall),
    col('energy', (r) => r.energy),
    col('pain', (r) => r.pain),
    col('mood', (r) => r.mood),
    col('appetite', (r) => r.appetite),
    col('sleep_hours', (r) => r.sleepHours),
    ...code<DailyHealthCsvRow>('sleep_quality', 'sleepQuality', (r) => r.sleepQuality),
    col('bm_count', (r) => r.bmCount),
    col('bristol_type', (r) => r.bristolType),
    col('gas_passed', (r) => r.gasPassed),
    col('ostomy_emptyings', (r) => r.ostomyOutput?.emptyings),
    ...code<DailyHealthCsvRow>('ostomy_consistency', 'ostomyConsistency', (r) => r.ostomyOutput?.consistency),
    col('ostomy_volume_ml', (r) => r.ostomyOutput?.volumeMl),
    col('weight_value', (r) => r.weight?.value),
    col('weight_unit', (r) => r.weight?.unit),
    col('weight_kg', (r) => (r.weight === undefined ? undefined : toKg(r.weight.value, r.weight.unit))),
    col('temperature_value', (r) => r.temperature?.value),
    col('temperature_unit', (r) => r.temperature?.unit),
    col('temperature_c', (r) =>
      r.temperature === undefined ? undefined : toCelsius(r.temperature.value, r.temperature.unit),
    ),
    col('fluid_ml_auto', (r) => r.fluidMlAuto),
    col('fluid_ml_override', (r) => r.fluidMlOverride),
    col('fluid_ml_effective', (r) => r.fluidMlEffective),
    col('meals_count', (r) => r.mealsCount),
    col('notes', (r) => r.notes),
  ],
  rows: ({ tables }) => {
    const mealsByDate = new Map<string, AggregateMeal[]>();
    for (const meal of liveRows(tables.meals)) {
      mealsByDate.set(meal.localDate, [...(mealsByDate.get(meal.localDate) ?? []), meal]);
    }
    return liveRows(tables.dailyHealth)
      .sort((a, b) => a.localDate.localeCompare(b.localDate))
      .map((row) => {
        const meals = mealsByDate.get(row.localDate) ?? [];
        const auto = fluidAutoMl(meals, row.localDate).ml;
        return {
          ...row,
          fluidMlAuto: auto,
          fluidMlEffective: effectiveFluidMl(auto, row),
          mealsCount: mealsCount(meals, row.localDate),
        };
      });
  },
};
