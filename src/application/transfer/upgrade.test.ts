// Spec 007 T16 (unit part, AC17): the importer chain runs on the golden v1 files and yields envelopes that pass the
// current strict schema; the chain applies exactly the steps from the file's version onward.
import { describe, expect, it } from 'vitest';
import golden from '../../test/fixtures/export/v1.json';
import minimal from '../../test/fixtures/export/v1-minimal.json';
import { CURRENT_EXPORT_VERSION, ExportEnvelopeV1Schema } from '../../domain/schemas/export-envelope';
import { detect, type VersionedEnvelope } from './detect';
import { IMPORTER_STEPS, type ImporterStep } from './importers';
import { upgrade } from './upgrade';

function detected(file: unknown): VersionedEnvelope {
  const text = JSON.stringify(file);
  const result = detect(text, text.length);
  if (result.kind !== 'ok') throw new Error(`expected ok, got ${result.kind}`);
  return result.envelope;
}

describe('importer chain', () => {
  it('has one step per version below CURRENT_EXPORT_VERSION (empty in v1)', () => {
    expect(CURRENT_EXPORT_VERSION).toBe(1);
    expect(IMPORTER_STEPS).toHaveLength(CURRENT_EXPORT_VERSION - 1);
  });

  it.each([
    ['v1-minimal.json', minimal],
    ['v1.json', golden],
  ])('%s passes detect → upgrade → strict schema unchanged', (_name, file) => {
    const upgraded = upgrade(detected(file));
    expect(upgraded).toEqual(file);
    expect(ExportEnvelopeV1Schema.safeParse(upgraded).success).toBe(true);
  });

  it('runs only the steps from the file version onward, in order', () => {
    const calls: string[] = [];
    const step =
      (name: string, to: number): ImporterStep =>
      (envelope) => {
        calls.push(name);
        return { ...envelope, exportVersion: to };
      };
    const steps = [step('1→2', 2), step('2→3', 3), step('3→4', 4)];
    const base = detected(minimal);

    expect(upgrade({ ...base, exportVersion: 1 }, steps).exportVersion).toBe(4);
    expect(calls).toEqual(['1→2', '2→3', '3→4']);

    calls.length = 0;
    expect(upgrade({ ...base, exportVersion: 3 }, steps).exportVersion).toBe(4);
    expect(calls).toEqual(['3→4']);

    calls.length = 0;
    expect(upgrade({ ...base, exportVersion: 4 }, steps).exportVersion).toBe(4);
    expect(calls).toEqual([]);
  });
});
