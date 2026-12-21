// Fluid display in the user's unit (spec 004 §B11 display rounding: nearest 10 ml or 0.5 fl oz, at render only).
import { displayFlOz, displayMl } from '../../../domain/aggregates/daily-aggregates';
import type { FluidDisplayUnit } from '../../../domain/reference/units';
import { mealStrings as s } from '../strings';

export type FluidUnit = FluidDisplayUnit;

export const formatFluid = (ml: number, unit: FluidUnit) =>
  unit === 'fl_oz' ? s.today.flOz(displayFlOz(ml)) : s.today.ml(displayMl(ml));
