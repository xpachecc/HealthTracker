// `goals.csv`: header only in v1 (spec 007 §Data; goals are v2). Columns verbatim from spec 009 "Export / import";
// spec 009 fills the rows when the Goal schema lands.
import { col, type CsvFileDef } from './columns';

export const GOAL_CSV_COLUMNS = [
  'id',
  'title',
  'type',
  'type_label',
  'rule_kind',
  'metric_id',
  'params_json',
  'comparator',
  'target',
  'required_days',
  'window_days',
  'days',
  'start_date',
  'end_date',
  'status',
  'status_label',
  'met_at',
  'evidence_count',
  'ended_by',
  'archived_at',
  'notes',
] as const;

export const goalsCsv: CsvFileDef<never> = {
  file: 'goals.csv',
  columns: GOAL_CSV_COLUMNS.map((name) => col<never>(name, () => undefined)),
  rows: () => [],
};
