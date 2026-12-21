// Unit enums (DATA_MODEL §1.3). Conversions live only in domain/units/convert.ts.
import { z } from 'zod';

export const QUANTITY_UNITS = ['cup', 'tbsp', 'tsp', 'oz', 'fl_oz', 'g', 'ml', 'piece', 'serving', 'bites', 'sips'] as const;
export const WEIGHT_UNITS = ['kg', 'lb'] as const;
export const TEMPERATURE_UNITS = ['c', 'f'] as const;
export const DISTANCE_UNITS = ['m', 'km', 'mi'] as const;
/** Display preference only; derived fluids are always ml. */
export const FLUID_DISPLAY_UNITS = ['ml', 'fl_oz'] as const;

export const QuantityUnit = z.enum(QUANTITY_UNITS);
export const WeightUnit = z.enum(WEIGHT_UNITS);
export const TemperatureUnit = z.enum(TEMPERATURE_UNITS);
export const DistanceUnit = z.enum(DISTANCE_UNITS);
export const FluidDisplayUnit = z.enum(FLUID_DISPLAY_UNITS);

export type QuantityUnit = z.infer<typeof QuantityUnit>;
export type WeightUnit = z.infer<typeof WeightUnit>;
export type TemperatureUnit = z.infer<typeof TemperatureUnit>;
export type DistanceUnit = z.infer<typeof DistanceUnit>;
export type FluidDisplayUnit = z.infer<typeof FluidDisplayUnit>;
