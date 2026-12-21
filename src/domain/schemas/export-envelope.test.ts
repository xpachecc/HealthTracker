import { describe, expect, it } from 'vitest';
import { CURRENT_EXPORT_VERSION, ExportEnvelopeV1Schema, USER_TABLE_NAMES } from './export-envelope';

const emptyTables = Object.fromEntries(USER_TABLE_NAMES.map((name) => [name, []]));
const envelope = {
  format: 'healthtracker-export',
  exportVersion: 1,
  appVersion: '0.0.0',
  dbVersion: 1,
  exportedAt: '2026-10-24T13:05:00.000Z',
  exportedTz: 'America/Chicago',
  includesDeleted: true,
  tables: emptyTables,
};

describe('ExportEnvelopeV1Schema', () => {
  it('lists exactly the 11 user tables', () => {
    expect(USER_TABLE_NAMES).toHaveLength(11);
    expect(USER_TABLE_NAMES).not.toContain('changes');
  });

  it('parses an envelope with empty tables', () => {
    expect(ExportEnvelopeV1Schema.parse(envelope)).toEqual(envelope);
  });

  it('rejects infrastructure tables and unknown top-level keys', () => {
    expect(ExportEnvelopeV1Schema.safeParse({ ...envelope, tables: { ...emptyTables, drafts: [] } }).success).toBe(
      false,
    );
    expect(ExportEnvelopeV1Schema.safeParse({ ...envelope, extra: 1 }).success).toBe(false);
  });

  it('validates against CURRENT_EXPORT_VERSION 1', () => {
    expect(CURRENT_EXPORT_VERSION).toBe(1);
    expect(ExportEnvelopeV1Schema.safeParse({ ...envelope, exportVersion: CURRENT_EXPORT_VERSION }).success).toBe(true);
  });

  it('rejects a missing user table and includesDeleted other than true', () => {
    const { alerts: _alerts, ...missing } = emptyTables;
    void _alerts;
    expect(ExportEnvelopeV1Schema.safeParse({ ...envelope, tables: missing }).success).toBe(false);
    expect(ExportEnvelopeV1Schema.safeParse({ ...envelope, includesDeleted: false }).success).toBe(false);
  });

  it('rejects an unknown exportVersion', () => {
    expect(ExportEnvelopeV1Schema.safeParse({ ...envelope, exportVersion: 2 }).success).toBe(false);
  });
});
