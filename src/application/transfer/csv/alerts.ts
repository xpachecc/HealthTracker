// `alerts.csv` (spec 007 §Data "CSV files"): one row per live alert with its rendered `message` snapshot.
import type { Alert } from '../../../domain/schemas/alert';
import { baseColumns, code, col, liveRows, type CsvFileDef } from './columns';

export const alertsCsv: CsvFileDef<Alert> = {
  file: 'alerts.csv',
  columns: [
    ...baseColumns<Alert>(),
    ...code<Alert>('kind', 'alertKind', (r) => r.kind),
    col('source', (r) => r.source),
    col('status', (r) => r.status),
    col('read_at_utc', (r) => r.readAt),
    col('message', (r) => r.message),
    col('rule_id', (r) => r.ruleId),
    ...code<Alert>('stage_code', 'dietStage', (r) => r.stageCode),
    col('related_type', (r) => r.relatedType),
    col('related_id', (r) => r.relatedId),
    col('related_parent_id', (r) => r.relatedParentId),
    col('supersedes_id', (r) => r.supersedesId),
  ],
  rows: ({ tables }) => liveRows(tables.alerts),
};
