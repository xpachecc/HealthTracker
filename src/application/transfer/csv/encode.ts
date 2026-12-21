// RFC 4180 CSV encoder for the spreadsheet export (spec 007 B2, AC8/AC10): comma separator, CRLF line ends, fields
// quoted when they contain a comma, quote, CR or LF (quotes doubled), UTF-8 BOM per file. Text cells starting with
// `=`, `+`, `-`, `@`, TAB or CR get a leading `'` so spreadsheets don't run them as formulas; numbers never do.
// Soft-deleted rows are never written.
import type { CsvColumn, CsvContext, CsvFileDef, CsvSource } from './columns';

export const CSV_BOM = '\uFEFF';
export const CSV_EOL = '\r\n';

/** A cell value: numbers and booleans are typed so only text gets the formula guard. Empty = absent. */
export type CsvCell = string | number | boolean | undefined | null;

const FORMULA_START = /^[=+\-@\t\r]/;
const NEEDS_QUOTES = /[",\r\n]/;

/** One encoded field. */
export function encodeField(cell: CsvCell): string {
  if (cell === undefined || cell === null) return '';
  if (typeof cell === 'number') return Number.isFinite(cell) ? String(cell) : '';
  if (typeof cell === 'boolean') return cell ? 'true' : 'false';
  const text = FORMULA_START.test(cell) ? `'${cell}` : cell;
  return NEEDS_QUOTES.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function isLive(row: unknown): boolean {
  return typeof row !== 'object' || row === null || (row as { deletedAt?: unknown }).deletedAt === undefined;
}

/** BOM + header row + one row per live record, each line ending in CRLF. */
export function encodeCsv<R>(columns: readonly CsvColumn<R>[], rows: readonly R[], ctx: CsvContext): string {
  const lines = [columns.map((column) => encodeField(column.name)).join(',')];
  for (const row of rows) {
    if (!isLive(row)) continue;
    lines.push(columns.map((column) => encodeField(column.value(row, ctx))).join(','));
  }
  return CSV_BOM + lines.map((line) => line + CSV_EOL).join('');
}

/** The encoded content of one CSV file of the zip. */
export function encodeCsvFile<R>(def: CsvFileDef<R>, source: CsvSource, ctx: CsvContext): string {
  return encodeCsv(def.columns, def.rows(source), ctx);
}
