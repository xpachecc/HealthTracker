// Quantity parsing and unit conversion (DATA_MODEL §1.3, spec 004 §B4/B11, AC13, AC42). The only place conversions
// live. Pure.
import { MEAL_LIMITS } from '../schemas/meal';
import type { QuantityUnit, TemperatureUnit, WeightUnit } from '../reference/units';

/** ml per US fluid ounce (DATA_MODEL §1.3). */
const FL_OZ_ML = 29.5735;

/** ml per unit for units convertible to volume. `oz` is mass; count units and `g` never convert. */
export const ML_PER_UNIT: Readonly<Partial<Record<QuantityUnit, number>>> = {
  cup: 240,
  tbsp: 15,
  tsp: 5,
  fl_oz: FL_OZ_ML,
  ml: 1,
};

/** Quantity in ml, or `null` when the unit doesn't convert to volume (`oz`, `g`, piece, serving, bites, sips). */
export function toMl(quantity: number, unit: QuantityUnit): number | null {
  const factor = ML_PER_UNIT[unit];
  return factor === undefined ? null : quantity * factor;
}

/** kg per lb (exact, international avoirdupois pound). */
export const KG_PER_LB = 0.45359237;

/** Weight in kg (spec 006 B7); the stored value keeps its entered unit. */
export function toKg(value: number, unit: WeightUnit): number {
  return unit === 'kg' ? value : value * KG_PER_LB;
}

/** Temperature in °C (spec 006 B7); the stored value keeps its entered unit. */
export function toCelsius(value: number, unit: TemperatureUnit): number {
  return unit === 'c' ? value : ((value - 32) * 5) / 9;
}

/** fl oz → integer ml (spec 006 AC15: 10 fl oz → round(295.735) = 296 ml). */
export function flOzToMl(flOz: number): number {
  return Math.round(flOz * FL_OZ_ML);
}

/** ml → fl oz rounded to 0.1 (entry precision), so a 0.1-step fl oz entry round-trips through integer ml. */
export function mlToFlOz(ml: number): number {
  return Math.round((ml / FL_OZ_ML) * 10) / 10;
}

const VULGAR_FRACTIONS: Readonly<Record<string, number>> = { '¼': 0.25, '½': 0.5, '¾': 0.75 };
const DECIMAL = /^\d*\.?\d+$/;
const FRACTION = /^(\d+)\/(\d+)$/;

/**
 * Parses typed quantities: decimals ("1.5", ".5", "2"), simple fractions ("1/2") and the glyphs "¼" "½" "¾".
 * Returns `null` for 0, negative, > 10,000 or non-numeric input.
 */
export function parseQuantity(text: string): number | null {
  const value = text.trim();
  let result: number | undefined;
  const glyph = VULGAR_FRACTIONS[value];
  if (glyph !== undefined) {
    result = glyph;
  } else if (DECIMAL.test(value)) {
    result = Number(value);
  } else {
    const match = FRACTION.exec(value);
    if (match) {
      const denominator = Number(match[2]);
      result = denominator === 0 ? undefined : Number(match[1]) / denominator;
    }
  }
  if (result === undefined || !Number.isFinite(result) || result <= 0 || result > MEAL_LIMITS.quantityMax) return null;
  return result;
}
