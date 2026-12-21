// Spec 007 T16 (AC17): every golden export `src/test/fixtures/export/v{N}*.json` passes the import pipeline — detect →
// upgrade chain → normalize → strict validation — on every build, with derived fields already consistent and no
// warnings. Golden files are kept forever and never edited after the v1 release (testing.md; 005 review SF-2 follow-up):
// a changed exported shape adds a new golden file plus an importer step (ADR-0006). `v1-full.json` is the combined v1
// file (every table with rows except the v2 stubs, profile with care team, stage history with a regress and a
// tombstone, a deleted meal, settings with hidden built-in and custom symptoms).
import { describe, expect, it } from 'vitest';
import { checkHistoryInvariants } from '../../domain/diet/history-invariants';
import { normalize } from '../../domain/merge/normalize';
import { crossValidate } from '../../domain/merge/validate';
import { CURRENT_EXPORT_VERSION, USER_TABLE_NAMES } from '../../domain/schemas/export-envelope';
import { detect } from './detect';
import { upgrade } from './upgrade';

const files = import.meta.glob<{ default: unknown }>('../../test/fixtures/export/v*.json', { eager: true });
const golden = Object.entries(files).map(([path, module]) => [path.split('/').at(-1) ?? path, module.default] as const);

describe('golden export files (T16)', () => {
  it('include one file per export version up to CURRENT_EXPORT_VERSION, and the combined v1 file', () => {
    const names = golden.map(([name]) => name);
    for (let version = 1; version <= CURRENT_EXPORT_VERSION; version += 1) expect(names).toContain(`v${version}.json`);
    expect(names).toContain('v1-full.json');
    expect(names.length).toBeGreaterThanOrEqual(8);
  });

  it.each(golden)('%s imports: detect → upgrade → normalize → validate with no errors or warnings', (_name, file) => {
    const text = JSON.stringify(file);
    const detected = detect(text, text.length);
    if (detected.kind !== 'ok') throw new Error(`detect: ${detected.kind}`);
    const candidate = normalize(upgrade(detected.envelope));
    expect(candidate).toEqual(file); // derived fields in the file are already the recomputed ones
    const result = crossValidate(candidate, undefined, 'replace');
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.envelope).toBeDefined();
  });

  it('v1-full.json covers every table that has v1 rows, with tombstones and a valid stage history', () => {
    const [, file] = golden.find(([name]) => name === 'v1-full.json') ?? [];
    const text = JSON.stringify(file);
    const detected = detect(text, text.length);
    if (detected.kind !== 'ok') throw new Error('detect');
    const envelope = crossValidate(normalize(upgrade(detected.envelope)), undefined, 'replace').envelope;
    if (envelope === undefined) throw new Error('invalid');
    for (const name of USER_TABLE_NAMES) {
      if (name === 'exerciseSessions' || name === 'goals') continue; // v2 tables: stub schemas, no v1 rows
      expect(envelope.tables[name].length, name).toBeGreaterThan(0);
    }
    expect(envelope.tables.profile[0]?.careTeam.length).toBeGreaterThan(0);
    expect(envelope.tables.settings[0]?.hiddenSymptomCodes.some((code) => code.startsWith('custom:'))).toBe(true);
    expect(envelope.tables.dietStageEntries.some((entry) => entry.deletedAt !== undefined)).toBe(true);
    expect(envelope.tables.dietStageEntries.some((entry) => entry.direction === 'regress')).toBe(true);
    expect(envelope.tables.meals.some((meal) => meal.deletedAt !== undefined)).toBe(true);
    expect(checkHistoryInvariants(envelope.tables.dietStageEntries, new Date(envelope.exportedAt))).toEqual([]);
  });
});
