// `diet_stages.csv` (spec 007 §Data "CSV files"): one row per live stage entry, with the derived `duration_days`
// (spec 003 "Durations": calendar days in the device zone, the open entry up to now).
import { periodDays } from '../../../domain/diet/duration';
import { stageOrder } from '../../../domain/reference/diet-stages';
import type { DietStageEntry } from '../../../domain/schemas/diet-stage-entry';
import { baseColumns, code, col, instant, liveRows, type CsvFileDef } from './columns';

export type DietStageCsvRow = DietStageEntry & { durationDays: number };

export const dietStagesCsv: CsvFileDef<DietStageCsvRow> = {
  file: 'diet_stages.csv',
  columns: [
    ...baseColumns<DietStageCsvRow>(),
    ...code<DietStageCsvRow>('stage_code', 'dietStage', (r) => r.stageCode),
    col('stage_order', (r) => stageOrder(r.stageCode)),
    ...instant<DietStageCsvRow>('started_at', (r) => r.startedAt),
    ...instant<DietStageCsvRow>('ended_at', (r) => r.endedAt),
    col('tz', (r) => r.tz),
    col('direction', (r) => r.direction),
    col('duration_days', (r) => r.durationDays),
    col('notes', (r) => r.notes),
  ],
  rows: ({ tables, now, tz }) =>
    liveRows(tables.dietStageEntries)
      .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))
      .map((entry) => ({ ...entry, durationDays: periodDays(entry, now, tz) })),
};
