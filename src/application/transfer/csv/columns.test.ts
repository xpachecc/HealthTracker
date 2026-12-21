// Spec 007 T9 (AC9): code columns get a `_label` sibling; instants become `_utc` + `_local` in the row's tz (DST).
import { describe, expect, it } from 'vitest';
import type { LabelResolver } from '../../ports/label-resolver';
import { baseColumns, code, col, instant, list, localDateTime, type CsvColumn } from './columns';
import { CSV_BOM, encodeCsv } from './encode';

const labels: LabelResolver = {
  label: (vocabulary, value) => (vocabulary === 'mealType' && value === 'lunch' ? 'Lunch' : undefined),
};
const ctx = { labels };

type Row = {
  id: string;
  createdAt: string;
  updatedAt: string;
  tz: string;
  mealType?: string;
  eatenAt?: string;
  tags?: string[];
};
const row: Row = {
  id: 'r1',
  createdAt: '2026-10-24T17:40:00.000Z',
  updatedAt: '2026-10-24T17:41:00.000Z',
  tz: 'America/Chicago',
  mealType: 'lunch',
  eatenAt: '2026-10-24T17:40:00.000Z',
  tags: ['soft', 'custom:x'],
};

const values = (columns: CsvColumn<Row>[], r: Row = row) => columns.map((c) => [c.name, c.value(r, ctx)]);

describe('CSV column helpers (T9)', () => {
  it('code → code + label; unknown codes and absent values get an empty label', () => {
    expect(values(code('meal_type', 'mealType', (r) => r.mealType))).toEqual([
      ['meal_type', 'lunch'],
      ['meal_type_label', 'Lunch'],
    ]);
    expect(
      values(
        code('meal_type', 'mealType', (r) => r.mealType),
        { ...row, mealType: 'brunch' },
      )[1],
    ).toEqual(['meal_type_label', undefined]);
    expect(
      values(
        code('meal_type', 'mealType', (r) => r.mealType),
        { ...row, mealType: undefined },
      ),
    ).toEqual([
      ['meal_type', undefined],
      ['meal_type_label', undefined],
    ]);
  });

  it('instant → _utc as stored + _local in the row tz', () => {
    expect(values(instant('eaten_at', (r) => r.eatenAt))).toEqual([
      ['eaten_at_utc', '2026-10-24T17:40:00.000Z'],
      ['eaten_at_local', '2026-10-24 12:40'],
    ]);
  });

  it('_local follows DST: the repeated 01:30 on 2026-11-01 in Chicago, and other zones', () => {
    expect(localDateTime('2026-11-01T06:30:00.000Z', 'America/Chicago')).toBe('2026-11-01 01:30'); // CDT
    expect(localDateTime('2026-11-01T07:30:00.000Z', 'America/Chicago')).toBe('2026-11-01 01:30'); // CST
    expect(localDateTime('2026-03-08T08:30:00.000Z', 'America/Chicago')).toBe('2026-03-08 03:30'); // after the gap
    expect(localDateTime('2026-10-24T23:30:00.000Z', 'Europe/Berlin')).toBe('2026-10-25 01:30');
  });

  it('lists are ;-joined; base columns lead every entity file', () => {
    expect(values([list('tags', (r) => r.tags)])).toEqual([['tags', 'soft;custom:x']]);
    expect(values([list('tags', (r) => r.tags)], { ...row, tags: undefined })).toEqual([['tags', '']]);
    expect(encodeCsv([...baseColumns<Row>(), col<Row>('tz', (r) => r.tz)], [row], ctx)).toBe(
      `${CSV_BOM}id,created_at_utc,updated_at_utc,tz\r\nr1,2026-10-24T17:40:00.000Z,2026-10-24T17:41:00.000Z,America/Chicago\r\n`,
    );
  });
});
