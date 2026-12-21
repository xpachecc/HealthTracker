// Spec 007 T8 (RFC 4180 quoting, CRLF, BOM, newlines in notes, deleted rows excluded) and T10 (formula-injection
// guard on text cells only).
import { describe, expect, it } from 'vitest';
import type { LabelResolver } from '../../ports/label-resolver';
import { col, type CsvColumn } from './columns';
import { CSV_BOM, encodeCsv, encodeField } from './encode';

const ctx = { labels: { label: () => undefined } satisfies LabelResolver };
type Row = { id: string; note?: string; count?: number; flag?: boolean; deletedAt?: string };
const columns: CsvColumn<Row>[] = [
  col('id', (r) => r.id),
  col('note', (r) => r.note),
  col('count', (r) => r.count),
  col('flag', (r) => r.flag),
];

describe('encodeField (T8, T10)', () => {
  it.each([
    ['plain', 'plain'],
    ['a,b', '"a,b"'],
    ['say "hi"', '"say ""hi"""'],
    ['line1\nline2', '"line1\nline2"'],
    ['line1\r\nline2', '"line1\r\nline2"'],
    ['', ''],
  ])('quotes %j as RFC 4180 requires', (input, expected) => {
    expect(encodeField(input)).toBe(expected);
  });

  it('writes absent values as empty, booleans as true/false, numbers as is', () => {
    expect(encodeField(undefined)).toBe('');
    expect(encodeField(null)).toBe('');
    expect(encodeField(true)).toBe('true');
    expect(encodeField(false)).toBe('false');
    expect(encodeField(2.5)).toBe('2.5');
    expect(encodeField(Number.NaN)).toBe('');
  });

  it.each([
    ['-5 pain', "'-5 pain"],
    ['=SUM(A1)', "'=SUM(A1)"],
    ['+1 more', "'+1 more"],
    ['@home', "'@home"],
    ['\tindent', "'\tindent"],
    ['\rodd', `"'\rodd"`],
    ['=1,2', `"'=1,2"`],
  ])('prefixes text %j with an apostrophe (T10)', (input, expected) => {
    expect(encodeField(input)).toBe(expected);
  });

  it('never prefixes numbers, even negative ones (T10)', () => {
    expect(encodeField(-5)).toBe('-5');
    expect(encodeField(0)).toBe('0');
  });
});

describe('encodeCsv (T8)', () => {
  it('writes BOM, header and live rows with CRLF line ends', () => {
    const rows: Row[] = [
      { id: 'a', note: 'Felt fine,\nthen "tired"', count: 2, flag: true },
      { id: 'b', note: 'gone', deletedAt: '2026-10-24T00:00:00.000Z' },
      { id: 'c', count: -1, flag: false },
    ];
    expect(encodeCsv(columns, rows, ctx)).toBe(
      `${CSV_BOM}id,note,count,flag\r\na,"Felt fine,\nthen ""tired""",2,true\r\nc,,-1,false\r\n`,
    );
  });

  it('writes the header row for an empty table', () => {
    expect(encodeCsv(columns, [], ctx)).toBe(`${CSV_BOM}id,note,count,flag\r\n`);
  });

  it('keeps non-entity rows (no deletedAt field)', () => {
    expect(encodeCsv([col<{ k: string }>('k', (r) => r.k)], [{ k: 'x' }], ctx)).toBe(`${CSV_BOM}k\r\nx\r\n`);
  });
});
