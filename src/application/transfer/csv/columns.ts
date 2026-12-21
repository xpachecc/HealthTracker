// Column helpers for the CSV column maps (spec 007 §Data "CSV files", AC9): a code column gets a sibling `_label`
// (English label at export time via the LabelResolver); an instant becomes `<name>_utc` (ISO) + `<name>_local`
// (`YYYY-MM-DD HH:mm` in the row's own `tz`); arrays are `;`-joined; booleans `true/false`; absent values are empty.
import type { ExportEnvelopeV1 } from '../../../domain/schemas/export-envelope';
import type { LabelResolver, LabelVocabulary } from '../../ports/label-resolver';
import type { CsvCell } from './encode';

export interface CsvContext {
  labels: LabelResolver;
}

export interface CsvColumn<R> {
  name: string;
  value(row: R, ctx: CsvContext): CsvCell;
}

type Get<R, V> = (row: R) => V | undefined;

/** A text, number or boolean column as stored. */
export function col<R>(name: string, get: Get<R, CsvCell>): CsvColumn<R> {
  return { name, value: (row) => get(row) };
}

/** `;`-joined list (empty list = empty cell). */
export function list<R>(name: string, get: Get<R, readonly (string | number)[]>): CsvColumn<R> {
  return { name, value: (row) => (get(row) ?? []).join(';') };
}

/** `<name>` (code) + `<name>_label`. */
export function code<R>(name: string, vocabulary: LabelVocabulary, get: Get<R, string | number>): CsvColumn<R>[] {
  return [
    { name, value: (row) => get(row) },
    {
      name: `${name}_label`,
      value: (row, ctx) => {
        const value = get(row);
        return value === undefined ? undefined : ctx.labels.label(vocabulary, value);
      },
    },
  ];
}

const formatters = new Map<string, Intl.DateTimeFormat>();

/** `YYYY-MM-DD HH:mm` of `instant` in `tz` (24 h), via Intl (no date-fns `format`, which bloats the bundle). */
export function localDateTime(instant: string, tz: string): string {
  let formatter = formatters.get(tz);
  if (formatter === undefined) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    formatters.set(tz, formatter);
  }
  const parts = formatter.formatToParts(new Date(instant));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')} ${part('hour')}:${part('minute')}`;
}

/** `<name>_utc` (ISO as stored) + `<name>_local` in the row's `tz`. */
export function instant<R extends { tz: string }>(name: string, get: Get<R, string>): CsvColumn<R>[] {
  return [
    { name: `${name}_utc`, value: (row) => get(row) },
    {
      name: `${name}_local`,
      value: (row) => {
        const value = get(row);
        return value === undefined ? undefined : localDateTime(value, row.tz);
      },
    },
  ];
}

/** The common leading columns: `id`, `created_at_utc`, `updated_at_utc`. */
export function baseColumns<R extends { id: string; createdAt: string; updatedAt: string }>(): CsvColumn<R>[] {
  return [
    col('id', (row) => row.id),
    col('created_at_utc', (row) => row.createdAt),
    col('updated_at_utc', (row) => row.updatedAt),
  ];
}

/** What every CSV map reads: the export tables plus the clock values derived columns need. */
export interface CsvSource {
  tables: ExportEnvelopeV1['tables'];
  /** Export instant (open stage periods end "now"). */
  now: Date;
  /** Device zone at export (stage durations, spec 003). */
  tz: string;
}

/** One CSV file of the zip: name, columns and the rows it lists (live rows only). */
export interface CsvFileDef<R> {
  file: string;
  columns: readonly CsvColumn<R>[];
  rows(source: CsvSource): readonly R[];
}

export function liveRows<R extends { deletedAt?: string }>(rows: readonly R[]): R[] {
  return rows.filter((row) => row.deletedAt === undefined);
}
