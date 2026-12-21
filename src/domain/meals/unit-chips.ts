// Unit chips and stepper steps for the quantity input (spec 004 §B4, AC10). Pure.
import { QUANTITY_UNITS, type QuantityUnit } from '../reference/units';

export type UnitUsage = Readonly<Partial<Record<QuantityUnit, number>>>;

export const UNIT_CHIP_COUNT = 4;

const count = (usage: UnitUsage, unit: QuantityUnit): number => usage[unit] ?? 0;

/**
 * The 4 units most used for this food across live items (ties → global usage); when the food has fewer than 4 used
 * units (or none: "global top 4"), the rest are filled from global usage, then from the canonical unit order.
 */
export function unitChips(foodUsage: UnitUsage, globalUsage: UnitUsage): QuantityUnit[] {
  const canonical = (unit: QuantityUnit) => QUANTITY_UNITS.indexOf(unit);
  const byGlobal = (a: QuantityUnit, b: QuantityUnit) =>
    count(globalUsage, b) - count(globalUsage, a) || canonical(a) - canonical(b);
  const foodRanked = QUANTITY_UNITS.filter((unit) => count(foodUsage, unit) > 0).sort(
    (a, b) => count(foodUsage, b) - count(foodUsage, a) || byGlobal(a, b),
  );
  const globalRanked = QUANTITY_UNITS.filter((unit) => count(globalUsage, unit) > 0).sort(byGlobal);
  const chips: QuantityUnit[] = [];
  for (const unit of [...foodRanked, ...globalRanked, ...QUANTITY_UNITS]) {
    if (chips.length === UNIT_CHIP_COUNT) break;
    if (!chips.includes(unit)) chips.push(unit);
  }
  return chips;
}

const STEPS: Readonly<Record<QuantityUnit, number>> = {
  cup: 0.25,
  serving: 0.25,
  piece: 0.25,
  bites: 1,
  sips: 1,
  tbsp: 1,
  tsp: 1,
  oz: 1,
  fl_oz: 1,
  g: 10,
  ml: 10,
};

/** Stepper step: ¼ for cup/serving/piece; 1 for bites/sips/tbsp/tsp/oz/fl_oz; 10 for g/ml. */
export function stepFor(unit: QuantityUnit): number {
  return STEPS[unit];
}
