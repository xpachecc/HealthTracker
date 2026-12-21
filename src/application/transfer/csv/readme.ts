// `README.txt` of the spreadsheet export (spec 007 AC12; D6 "export header"): export date/time and app version, the
// patient summary (procedure, surgery and discharge dates, ostomy, current diet stage), the care team, every file with
// a one-line description, how the derived columns are computed, and the fixed disclaimer. Plain text, CRLF lines.
import { stageAt } from '../../../domain/diet/stage-at';
import type { ExportEnvelopeV1 } from '../../../domain/schemas/export-envelope';
import type { LabelResolver } from '../../ports/label-resolver';
import { localDateTime } from './columns';

export const README_FILE = 'README.txt';

export const README_DISCLAIMER =
  'This is a personal journal, not a medical record. Patterns are observations, not medical advice.';

/** One line per file, in zip order (AC12 "a list of files with one-line descriptions"). */
export const CSV_FILE_DESCRIPTIONS: readonly (readonly [file: string, description: string])[] = [
  [README_FILE, 'This file.'],
  ['profile.csv', 'Your surgery details and the foods you listed to watch (allergies, intolerances, preferences).'],
  ['care_team.csv', 'Care-team contacts: name, role and phone.'],
  ['settings.csv', 'Display units, the meal-linking window, tracking sections and hidden symptoms.'],
  ['diet_stages.csv', 'Diet stage history, one row per stage period.'],
  ['foods.csv', 'Your food list, with the status you set for each food.'],
  ['meal_items.csv', 'Every food or drink logged, one row per item, with its meal repeated on each row.'],
  ['reactions.csv', 'Symptoms logged, with the meals you linked them to.'],
  ['custom_symptoms.csv', 'Symptoms you added yourself.'],
  ['daily_health.csv', 'Daily check-ins, one row per day.'],
  ['exercise_sessions.csv', 'Exercise sessions (header only in this version).'],
  ['goals.csv', 'Goals (header only in this version).'],
  ['alerts.csv', 'Notes and care prompts the app showed after an entry.'],
];

/** How each derived (computed at export) column is worked out. */
export const DERIVED_COLUMN_NOTES: readonly (readonly [column: string, how: string])[] = [
  ['*_label', 'The English name of the code in the column before it.'],
  ['*_utc / *_local', 'The same moment in UTC and as local date and time in the time zone of the entry (tz column).'],
  [
    'meal_items.csv fluid_ml',
    'For drinks: the quantity in ml (or quantity × ml per unit), times the share eaten. 0 if the amount has no volume.',
  ],
  [
    'meal_items.csv protein_g_eaten, fiber_g_eaten',
    'Grams you entered, or the food’s grams per unit × quantity when the units match, times the share eaten.',
  ],
  ['meal_items.csv stage_at_meal', 'The diet stage in your history at the time of the meal.'],
  [
    'reactions.csv link_status',
    '"linked" when you picked the meals it followed, "not_food_related" when you said it wasn’t about food.',
  ],
  ['daily_health.csv fluid_ml_auto', 'Sum of fluid_ml of that day’s logged items.'],
  [
    'daily_health.csv fluid_ml_effective',
    'Your own fluid total for the day when you entered one, otherwise fluid_ml_auto.',
  ],
  [
    'daily_health.csv meals_count',
    'Meals and snacks logged that day (drinks and items marked as not eaten don’t count).',
  ],
  ['daily_health.csv weight_kg, temperature_c', 'Weight and temperature converted to kg and °C.'],
  [
    'diet_stages.csv duration_days',
    'Calendar days from the start to the end of the stage (to today for the current stage).',
  ],
  ['foods.csv times_eaten', 'Meals in which the food was eaten (items marked as not eaten don’t count).'],
  ['foods.csv is_builtin', '"true" for foods that came with the app.'],
];

export interface ReadmeInput {
  tables: ExportEnvelopeV1['tables'];
  exportedAt: string;
  exportedTz: string;
  appVersion: string;
  labels: LabelResolver;
}

const NOT_SET = 'Not set';

function profileLines({ tables, exportedAt, labels }: ReadmeInput): string[] {
  const profile = tables.profile.find((row) => row.deletedAt === undefined);
  const procedure =
    profile?.procedureType === undefined
      ? NOT_SET
      : profile.procedureType === 'other' && profile.procedureOther !== undefined
        ? profile.procedureOther
        : (labels.label('procedure', profile.procedureType) ?? profile.procedureType);
  const ostomyCode = profile?.ostomy;
  let ostomy = ostomyCode === undefined ? NOT_SET : (labels.label('ostomy', ostomyCode) ?? ostomyCode);
  if (ostomyCode !== undefined && ostomyCode !== 'none' && profile?.ostomyTemporary === true) {
    ostomy +=
      profile.plannedReversalDate === undefined
        ? ' (temporary)'
        : ` (temporary, reversal planned ${profile.plannedReversalDate})`;
  }
  const stage = stageAt(tables.dietStageEntries, exportedAt)?.stageCode;
  return [
    'Patient summary',
    `  Procedure: ${procedure}`,
    `  Surgery date: ${profile?.surgeryDate ?? NOT_SET}`,
    `  Hospital discharge date: ${profile?.dischargeDate ?? NOT_SET}`,
    `  Ostomy: ${ostomy}`,
    `  Current diet stage: ${stage === undefined ? NOT_SET : (labels.label('dietStage', stage) ?? stage)}`,
  ];
}

function careTeamLines({ tables, labels }: ReadmeInput): string[] {
  const members = tables.profile.find((row) => row.deletedAt === undefined)?.careTeam ?? [];
  if (members.length === 0) return ['Care team', '  None listed'];
  return [
    'Care team',
    ...members.map((m) => `  ${m.name} — ${labels.label('careTeamRole', m.role) ?? m.role} — ${m.phone}`),
  ];
}

/** The README text (CRLF line ends). */
export function buildReadme(input: ReadmeInput): string {
  const lines = [
    'HealthTracker — spreadsheet export',
    '',
    `Exported: ${localDateTime(input.exportedAt, input.exportedTz)} (${input.exportedTz})`,
    `App version: ${input.appVersion}`,
    '',
    README_DISCLAIMER,
    '',
    ...profileLines(input),
    '',
    ...careTeamLines(input),
    '',
    'Files',
    ...CSV_FILE_DESCRIPTIONS.map(([file, description]) => `  ${file}: ${description}`),
    '',
    'How the files are laid out',
    '  One row per entry; deleted entries are left out. Codes have a _label column with their English name.',
    '  Lists are separated by ";". Yes/no values are "true" or "false". Empty cells mean nothing was entered.',
    '',
    'Computed columns',
    ...DERIVED_COLUMN_NOTES.map(([column, how]) => `  ${column}: ${how}`),
  ];
  return lines.map((line) => `${line}\r\n`).join('');
}
