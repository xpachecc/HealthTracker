// Check-in field rules and mappers (spec 006 §Data field mapping, AC8, AC11, AC12, AC15–AC17, B7). Pure. Ranges come
// from `DAILY_HEALTH_LIMITS`; conversions only from `domain/units/convert.ts`. These mirror the schema checks so a
// form can show "Check the value" before anything is saved.
import type { FluidDisplayUnit, TemperatureUnit, WeightUnit } from '../reference/units';
import { DAILY_HEALTH_LIMITS } from '../schemas/daily-health';
import { flOzToMl, mlToFlOz, toCelsius, toKg } from '../units/convert';

/** Tolerance for float comparisons at range edges (e.g. 93.2 °F → 34 °C). */
const EPSILON = 1e-9;

const within = (value: number, min: number, max: number) => value >= min - EPSILON && value <= max + EPSILON;

/** Weight within 20–300 kg equivalent (AC16). */
export function isWeightInRange(weight: { value: number; unit: WeightUnit }): boolean {
  return (
    Number.isFinite(weight.value) &&
    within(toKg(weight.value, weight.unit), DAILY_HEALTH_LIMITS.weightKgMin, DAILY_HEALTH_LIMITS.weightKgMax)
  );
}

/** Temperature within 34–43 °C equivalent, i.e. 93.2–109.4 °F (AC17). */
export function isTemperatureInRange(temperature: { value: number; unit: TemperatureUnit }): boolean {
  return (
    Number.isFinite(temperature.value) &&
    within(
      toCelsius(temperature.value, temperature.unit),
      DAILY_HEALTH_LIMITS.temperatureCMin,
      DAILY_HEALTH_LIMITS.temperatureCMax,
    )
  );
}

/** Sleep hours 0–24 in steps of 0.25 (AC8: the stepper moves by 0.5, typed values to 0.25). */
export function isValidSleepHours(hours: number): boolean {
  if (!Number.isFinite(hours) || hours < 0 || hours > DAILY_HEALTH_LIMITS.sleepHoursMax) return false;
  const quarters = hours / DAILY_HEALTH_LIMITS.sleepHoursStep;
  return Math.abs(quarters - Math.round(quarters)) < EPSILON;
}

/** "Passed gas?" chip state; `unset` = not answered (no "Not sure", D18). */
export type GasChoice = 'yes' | 'no' | 'unset';

/** AC12: Yes / No / unanswered → `gasPassed` true / false / absent. */
export function gasTriState(choice: GasChoice): boolean | undefined {
  if (choice === 'yes') return true;
  if (choice === 'no') return false;
  return undefined;
}

/** Inverse of `gasTriState` for rendering the stored value. */
export function gasChoiceOf(gasPassed: boolean | undefined): GasChoice {
  if (gasPassed === true) return 'yes';
  if (gasPassed === false) return 'no';
  return 'unset';
}

/**
 * AC11 / DM-006-2: when `bmCount` is 0, the stool type is cleared. Returns a copy with `bristolType: undefined`
 * (an explicit `undefined` clears the stored value in a patch merge); otherwise returns the input unchanged.
 */
export function clearBristolWhenNoBm<T extends { bmCount?: number; bristolType?: number }>(patch: T): T {
  return patch.bmCount === 0 ? { ...patch, bristolType: undefined } : patch;
}

/** Ostomy "Volume" entered in the user's fluid unit → stored integer ml (AC13, AC15: 10 fl oz → 296 ml). */
export function volumeToMl(value: number, unit: FluidDisplayUnit): number {
  return unit === 'fl_oz' ? flOzToMl(value) : Math.round(value);
}

/** Stored ml shown back in the entry unit (AC15: 296 ml → 10 fl oz). */
export function volumeFromMl(ml: number, unit: FluidDisplayUnit): number {
  return unit === 'fl_oz' ? mlToFlOz(ml) : ml;
}
