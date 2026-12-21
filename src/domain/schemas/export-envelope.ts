// Export envelope, exportVersion 1 (ARCH §11.4, ADR-0006). Infrastructure tables are never exported.
import { z } from 'zod';
import { AlertSchema } from './alert';
import { IanaTz, Instant } from './common';
import { CustomSymptomSchema } from './custom-symptom';
import { DailyHealthSchema } from './daily-health';
import { DietStageEntrySchema } from './diet-stage-entry';
import { ExerciseSessionSchema } from './exercise-session';
import { FoodSchema } from './food';
import { GoalSchema } from './goal';
import { MealSchema } from './meal';
import { PatientProfileSchema } from './patient-profile';
import { ReactionSchema } from './reaction';
import { SettingsSchema } from './settings';

export const EXPORT_FORMAT = 'healthtracker-export';
export const EXPORT_VERSION = 1;
/** The export version this build writes and validates against; older files are upgraded to it (ADR-0006). */
export const CURRENT_EXPORT_VERSION = EXPORT_VERSION;

/** The 11 user tables, in export order (DATA_MODEL §7). */
export const USER_TABLE_NAMES = [
  'profile',
  'settings',
  'dietStageEntries',
  'foods',
  'meals',
  'reactions',
  'customSymptoms',
  'dailyHealth',
  'exerciseSessions',
  'goals',
  'alerts',
] as const;
export type UserTableName = (typeof USER_TABLE_NAMES)[number];

export const ExportEnvelopeV1Schema = z
  .object({
    format: z.literal(EXPORT_FORMAT),
    exportVersion: z.literal(EXPORT_VERSION),
    appVersion: z.string().min(1),
    dbVersion: z.number().positive(),
    exportedAt: Instant,
    exportedTz: IanaTz,
    includesDeleted: z.literal(true),
    tables: z
      .object({
        profile: z.array(PatientProfileSchema),
        settings: z.array(SettingsSchema),
        dietStageEntries: z.array(DietStageEntrySchema),
        foods: z.array(FoodSchema),
        meals: z.array(MealSchema),
        reactions: z.array(ReactionSchema),
        customSymptoms: z.array(CustomSymptomSchema),
        dailyHealth: z.array(DailyHealthSchema),
        exerciseSessions: z.array(ExerciseSessionSchema),
        goals: z.array(GoalSchema),
        alerts: z.array(AlertSchema),
      })
      .strict(),
  })
  .strict();

export type ExportEnvelopeV1 = z.infer<typeof ExportEnvelopeV1Schema>;
/** The current envelope shape (`CURRENT_EXPORT_VERSION`). */
export type ExportEnvelope = ExportEnvelopeV1;
