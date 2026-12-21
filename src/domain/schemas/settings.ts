// Settings singleton (DATA_MODEL §3.2) plus `theme` (spec 001, OQ-001-1) and `dayCounters` (spec 002).
import { z } from 'zod';
import { DistanceUnit, FluidDisplayUnit, TemperatureUnit, WeightUnit } from '../reference/units';
import { BaseEntitySchema, Code, Instant } from './common';

export const SETTINGS_ID = 'settings';

/** Module ids (ARCH §5). Persistent contract: renaming/removing one requires a migration. */
export const MODULE_IDS = [
  'core',
  'diet',
  'meals',
  'reactions',
  'daily-health',
  'ostomy',
  'bowel',
  'exercise',
  'goals',
  'reports',
  'ai-notes',
] as const;
export const ModuleId = z.enum(MODULE_IDS);
export type ModuleId = z.infer<typeof ModuleId>;

export const THEMES = ['system', 'light', 'dark'] as const;
export const Theme = z.enum(THEMES);

export const DisplayUnitsSchema = z
  .object({
    weight: WeightUnit,
    temperature: TemperatureUnit,
    fluid: FluidDisplayUnit,
    distance: DistanceUnit,
  })
  .strict();
export type DisplayUnits = z.infer<typeof DisplayUnitsSchema>;

export const AiSettingsSchema = z
  .object({
    enabled: z.boolean(),
    consentAcceptedAt: Instant.optional(),
    consentVersion: z.number().int().min(1).optional(),
    sendConstraints: z.boolean(),
    modelOverride: z.string().trim().min(1).max(80).optional(),
  })
  .strict();

/** Which day counters Today and setup-done show (spec 002 AC28). Non-indexed; older rows parse to the default. */
export const DayCountersSchema = z
  .object({
    sinceSurgery: z.boolean(),
    atHome: z.boolean(),
  })
  .strict();
export type DayCounters = z.infer<typeof DayCountersSchema>;

export const SettingsSchema = BaseEntitySchema.extend({
  id: z.literal(SETTINGS_ID),
  /** Locale-based default, set when the row is first created (`defaultUnitsFor`). */
  units: DisplayUnitsSchema,
  theme: Theme.default('system'),
  dayCounters: DayCountersSchema.default({ sinceSurgery: true, atHome: true }),
  reactionWindowMinutes: z.number().int().min(60).max(1440).default(360),
  hiddenSymptomCodes: z.array(Code).default([]),
  /** Overrides of profile-derived module defaults; the `ai-notes` key is ignored (see `ai.enabled`). */
  modules: z.record(ModuleId, z.boolean()).default({}),
  ai: AiSettingsSchema.default({ enabled: false, sendConstraints: false }),
  /** 0 = Sunday … 6 = Saturday. Absent = use the device locale's first day of the week. */
  firstDayOfWeek: z.number().int().min(0).max(6).optional(),
}).strict();

export type Settings = z.infer<typeof SettingsSchema>;
export type SettingsInput = z.input<typeof SettingsSchema>;
