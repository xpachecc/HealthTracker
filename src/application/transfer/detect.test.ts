// Spec 007 T14 (invalid file variants, > 50 MB → AC15) and T15 (newer exportVersion refused → AC16).
import { describe, expect, it } from 'vitest';
import minimal from '../../test/fixtures/export/v1-minimal.json';
import { CURRENT_EXPORT_VERSION } from '../../domain/schemas/export-envelope';
import { MAX_IMPORT_BYTES, detect } from './detect';

const text = (value: unknown): string => JSON.stringify(value);
const ok = text(minimal);

describe('detect (T14 — invalid files)', () => {
  it.each([
    ['not JSON', 'this is not json'],
    ['truncated JSON', ok.slice(0, ok.length - 5)],
    ['empty file', ''],
    ['JSON null', 'null'],
    ['JSON array', '[]'],
    ['JSON string', '"healthtracker-export"'],
    ['missing format', text({ ...minimal, format: undefined })],
    ['wrong format', text({ ...minimal, format: 'other-app-export' })],
    ['missing exportVersion', text({ ...minimal, exportVersion: undefined })],
    ['string exportVersion', text({ ...minimal, exportVersion: '1' })],
    ['non-integer exportVersion', text({ ...minimal, exportVersion: 1.5 })],
    ['exportVersion 0', text({ ...minimal, exportVersion: 0 })],
    ['negative exportVersion', text({ ...minimal, exportVersion: -1 })],
  ])('%s → invalid', (_label, input) => {
    expect(detect(input, input.length)).toEqual({ kind: 'invalid' });
  });

  it('rejects a file larger than 50 MB without parsing it', () => {
    expect(MAX_IMPORT_BYTES).toBe(50 * 1024 * 1024);
    expect(detect(ok, MAX_IMPORT_BYTES + 1)).toEqual({ kind: 'invalid' });
  });

  it('accepts a file of exactly 50 MB', () => {
    expect(detect(ok, MAX_IMPORT_BYTES).kind).toBe('ok');
  });
});

describe('detect (T15 — newer versions)', () => {
  it('refuses an exportVersion above CURRENT_EXPORT_VERSION', () => {
    const newer = CURRENT_EXPORT_VERSION + 1;
    expect(detect(text({ ...minimal, exportVersion: newer }), 100)).toEqual({ kind: 'newer', exportVersion: newer });
  });
});

describe('detect (ok)', () => {
  it('returns the parsed envelope and its version for a current file', () => {
    const result = detect(ok, ok.length);
    expect(result).toEqual({ kind: 'ok', exportVersion: 1, envelope: minimal });
  });

  it('does not validate rows (left to the upgrade chain and validation)', () => {
    const odd = text({ format: 'healthtracker-export', exportVersion: 1, tables: { meals: [{ nonsense: true }] } });
    expect(detect(odd, odd.length).kind).toBe('ok');
  });
});
