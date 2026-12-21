// `exercise_sessions.csv`: header only in v1 (spec 007 §Data; exercise is v2). Columns verbatim from spec 008
// "Export / import impact"; spec 008 fills the rows when the ExerciseSession schema lands.
import { col, type CsvFileDef } from './columns';

export const EXERCISE_SESSION_CSV_COLUMNS = [
  'id',
  'local_date',
  'started_at',
  'tz',
  'activity',
  'activity_label',
  'custom_activity',
  'duration_minutes',
  'intensity',
  'intensity_label',
  'steps',
  'distance_value',
  'distance_unit',
  'pain_during',
  'pain_after',
  'felt_tags',
  'felt_tags_labels',
  'felt_notes',
  'source',
] as const;

export const exerciseSessionsCsv: CsvFileDef<never> = {
  file: 'exercise_sessions.csv',
  columns: EXERCISE_SESSION_CSV_COLUMNS.map((name) => col<never>(name, () => undefined)),
  rows: () => [],
};
