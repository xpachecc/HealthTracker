// DailyHealth (DATA_MODEL §3.9, spec 006 §Data field mapping, DM-006-1/2). Strict. One live row per `localDate`
// (enforced by the repository). Every measure is optional, but a row needs at least one field besides the common
// fields and `localDate` (`notes` alone counts). Weight and temperature are stored with the unit as entered; their
// ranges are checked in kg / °C equivalents via `domain/units/convert.ts`.
import { z } from 'zod';
import { TemperatureUnit, WeightUnit } from '../reference/units';
import { toCelsius, toKg } from '../units/convert';
import { BaseEntitySchema, LocalDate, NotesText, Score10 } from './common';

export const DAILY_HEALTH_LIMITS = {
  sleepHoursMax: 24,
  /** Typed sleep hours are multiples of 0.25 (the stepper moves by 0.5). */
  sleepHoursStep: 0.25,
  sleepQualityMin: 1,
  sleepQualityMax: 4,
  bmCountMax: 30,
  bristolMin: 1,
  bristolMax: 7,
  emptyingsMax: 30,
  volumeMlMax: 5_000,
  weightKgMin: 20,
  weightKgMax: 300,
  temperatureCMin: 34,
  temperatureCMax: 43,
  /** Weight and temperature values carry at most one decimal. */
  decimalStep: 0.1,
  fluidMlOverrideMax: 10_000,
} as const;

/** Validation issue messages are stable codes (ADR-0013); user-facing copy lives in the feature's `strings.ts`. */
export const DAILY_HEALTH_ISSUES = {
  noMeasure: 'dailyHealth.noMeasure',
  bristolWithoutBm: 'dailyHealth.bristolType.bmCountZero',
  sleepHoursStep: 'dailyHealth.sleepHours.step',
  ostomyOutputEmpty: 'dailyHealth.ostomyOutput.empty',
  weightOutOfRange: 'dailyHealth.weight.outOfRange',
  temperatureOutOfRange: 'dailyHealth.temperature.outOfRange',
  oneDecimal: 'dailyHealth.oneDecimal',
} as const;

/** Tolerance for float comparisons at range edges and step checks (e.g. 93.2 °F → 34 °C). */
const EPSILON = 1e-9;

function isMultipleOf(value: number, step: number): boolean {
  const scaled = value / step;
  return Math.abs(scaled - Math.round(scaled)) < EPSILON * Math.max(1, Math.abs(scaled));
}

/** Ostomy output consistency codes (spec 006 AC13; labels Watery · Thick liquid · Paste-like · Formed). */
export const OSTOMY_CONSISTENCY_CODES = ['liquid', 'thick_liquid', 'paste', 'formed'] as const;
export const OstomyConsistency = z.enum(OSTOMY_CONSISTENCY_CODES);
export type OstomyConsistency = z.infer<typeof OstomyConsistency>;

/** `{ emptyings?, volumeMl?, consistency? }`; omitted entirely when all three are absent (so `{}` is rejected). */
export const OstomyOutputSchema = z
  .object({
    emptyings: z.number().int().min(0).max(DAILY_HEALTH_LIMITS.emptyingsMax).optional(),
    volumeMl: z.number().int().min(0).max(DAILY_HEALTH_LIMITS.volumeMlMax).optional(),
    consistency: OstomyConsistency.optional(),
  })
  .strict()
  .refine((o) => o.emptyings !== undefined || o.volumeMl !== undefined || o.consistency !== undefined, {
    message: DAILY_HEALTH_ISSUES.ostomyOutputEmpty,
  });
export type OstomyOutput = z.infer<typeof OstomyOutputSchema>;

const oneDecimal = (value: number) => isMultipleOf(value, DAILY_HEALTH_LIMITS.decimalStep);

/** Weight as entered; 20–300 kg equivalent, one decimal. */
export const WeightSchema = z
  .object({ value: z.number().finite(), unit: WeightUnit })
  .strict()
  .superRefine((w, ctx) => {
    const kg = toKg(w.value, w.unit);
    if (kg < DAILY_HEALTH_LIMITS.weightKgMin - EPSILON || kg > DAILY_HEALTH_LIMITS.weightKgMax + EPSILON) {
      ctx.addIssue({ code: 'custom', path: ['value'], message: DAILY_HEALTH_ISSUES.weightOutOfRange });
    }
    if (!oneDecimal(w.value))
      ctx.addIssue({ code: 'custom', path: ['value'], message: DAILY_HEALTH_ISSUES.oneDecimal });
  });
export type Weight = z.infer<typeof WeightSchema>;

/** Temperature as entered (unit preserved); 34–43 °C equivalent (93.2–109.4 °F), one decimal. */
export const TemperatureSchema = z
  .object({ value: z.number().finite(), unit: TemperatureUnit })
  .strict()
  .superRefine((t, ctx) => {
    const c = toCelsius(t.value, t.unit);
    if (c < DAILY_HEALTH_LIMITS.temperatureCMin - EPSILON || c > DAILY_HEALTH_LIMITS.temperatureCMax + EPSILON) {
      ctx.addIssue({ code: 'custom', path: ['value'], message: DAILY_HEALTH_ISSUES.temperatureOutOfRange });
    }
    if (!oneDecimal(t.value))
      ctx.addIssue({ code: 'custom', path: ['value'], message: DAILY_HEALTH_ISSUES.oneDecimal });
  });
export type Temperature = z.infer<typeof TemperatureSchema>;

/** Object shape without cross-field rules (use for `.pick()` in forms); storage uses `DailyHealthSchema`. */
export const DailyHealthObjectSchema = BaseEntitySchema.extend({
  localDate: LocalDate,
  overall: Score10.optional(),
  energy: Score10.optional(),
  pain: Score10.optional(),
  mood: Score10.optional(),
  appetite: Score10.optional(),
  sleepHours: z
    .number()
    .min(0)
    .max(DAILY_HEALTH_LIMITS.sleepHoursMax)
    .refine((h) => isMultipleOf(h, DAILY_HEALTH_LIMITS.sleepHoursStep), DAILY_HEALTH_ISSUES.sleepHoursStep)
    .optional(),
  /** 1 Poor · 2 Fair · 3 Good · 4 Very good (DM-006-1). */
  sleepQuality: z
    .number()
    .int()
    .min(DAILY_HEALTH_LIMITS.sleepQualityMin)
    .max(DAILY_HEALTH_LIMITS.sleepQualityMax)
    .optional(),
  bmCount: z.number().int().min(0).max(DAILY_HEALTH_LIMITS.bmCountMax).optional(),
  /** Bristol stool type, most typical today; absent when `bmCount === 0` (DM-006-2). */
  bristolType: z.number().int().min(DAILY_HEALTH_LIMITS.bristolMin).max(DAILY_HEALTH_LIMITS.bristolMax).optional(),
  /** Absent = not answered (no "Not sure", D18). Shared by the bowel and ostomy sections. */
  gasPassed: z.boolean().optional(),
  ostomyOutput: OstomyOutputSchema.optional(),
  weight: WeightSchema.optional(),
  temperature: TemperatureSchema.optional(),
  /** Effective fluids = `fluidMlOverride ?? fluidAutoMl` (the auto-sum is never stored). */
  fluidMlOverride: z.number().int().min(0).max(DAILY_HEALTH_LIMITS.fluidMlOverrideMax).optional(),
  notes: NotesText.optional(),
}).strict();

type DailyHealthShape = z.infer<typeof DailyHealthObjectSchema>;

/** Every field that counts as a measure: all fields except the common fields and `localDate` (DM-006-2). */
export const DAILY_HEALTH_MEASURE_KEYS = [
  'overall',
  'energy',
  'pain',
  'mood',
  'appetite',
  'sleepHours',
  'sleepQuality',
  'bmCount',
  'bristolType',
  'gasPassed',
  'ostomyOutput',
  'weight',
  'temperature',
  'fluidMlOverride',
  'notes',
] as const satisfies readonly (keyof DailyHealthShape)[];
export type DailyHealthMeasureKey = (typeof DAILY_HEALTH_MEASURE_KEYS)[number];

/** True when at least one measure is present (not `undefined`). */
export function hasAnyMeasure(row: Partial<Record<DailyHealthMeasureKey, unknown>>): boolean {
  return DAILY_HEALTH_MEASURE_KEYS.some((key) => row[key] !== undefined);
}

function refineDailyHealth(row: DailyHealthShape, ctx: z.RefinementCtx): void {
  if (row.bmCount === 0 && row.bristolType !== undefined) {
    ctx.addIssue({ code: 'custom', path: ['bristolType'], message: DAILY_HEALTH_ISSUES.bristolWithoutBm });
  }
  if (!hasAnyMeasure(row)) {
    ctx.addIssue({ code: 'custom', path: [], message: DAILY_HEALTH_ISSUES.noMeasure });
  }
}

export const DailyHealthSchema = DailyHealthObjectSchema.superRefine(refineDailyHealth);

export type DailyHealth = z.infer<typeof DailyHealthSchema>;
export type DailyHealthInput = z.input<typeof DailyHealthSchema>;
