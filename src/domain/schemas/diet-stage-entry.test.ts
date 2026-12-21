import { describe, expect, it } from 'vitest';
import fixture from '../../test/fixtures/export/v1-stage-history.json';
import { ExportEnvelopeV1Schema } from './export-envelope';
import { DIET_STAGE_ISSUES, DietStageEntrySchema, type DietStageEntryInput } from './diet-stage-entry';

const base: DietStageEntryInput = {
  id: '6f1c2a8e-4b7d-4e2a-9c3f-1a2b3c4d5e6f',
  createdAt: '2026-10-18T15:00:00.000Z',
  updatedAt: '2026-10-18T15:00:00.000Z',
  tz: 'America/Chicago',
  schemaVersion: 1,
  stageCode: 'soft',
  startedAt: '2026-10-18T05:00:00.000Z',
  direction: 'start',
};

function issues(input: Record<string, unknown>): string[] {
  const result = DietStageEntrySchema.safeParse({ ...base, ...input });
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
}

describe('DietStageEntrySchema', () => {
  it('parses an open entry (no endedAt)', () => {
    expect(DietStageEntrySchema.parse(base)).toEqual(base);
  });

  it('parses a closed entry with endedAt after startedAt', () => {
    expect(issues({ endedAt: '2026-10-20T05:00:00.000Z', direction: 'advance' })).toEqual([]);
  });

  it('rejects endedAt equal to or before startedAt', () => {
    expect(issues({ endedAt: '2026-10-18T05:00:00.000Z' })).toEqual([DIET_STAGE_ISSUES.endedNotAfterStart]);
    expect(issues({ endedAt: '2026-10-17T05:00:00.000Z' })).toEqual([DIET_STAGE_ISSUES.endedNotAfterStart]);
  });

  it('accepts every stage code and direction, and rejects unknown ones', () => {
    for (const stageCode of ['npo', 'clear_liquid', 'full_liquid', 'pureed', 'soft', 'low_residue', 'regular']) {
      expect(issues({ stageCode })).toEqual([]);
    }
    for (const direction of ['start', 'advance', 'regress', 'change']) {
      expect(issues({ direction })).toEqual([]);
    }
    expect(issues({ stageCode: 'liquid' })).not.toEqual([]);
    expect(issues({ direction: 'setback' })).not.toEqual([]);
  });

  it('trims notes, caps them at 2,000 chars and rejects blank notes', () => {
    expect(DietStageEntrySchema.parse({ ...base, notes: '  Dr. Rivera at follow-up  ' }).notes).toBe(
      'Dr. Rivera at follow-up',
    );
    expect(issues({ notes: 'x'.repeat(2000) })).toEqual([]);
    expect(issues({ notes: 'x'.repeat(2001) })).not.toEqual([]);
    expect(issues({ notes: '   ' })).not.toEqual([]);
  });

  it('is strict and requires the stage fields', () => {
    expect(issues({ stage: 'soft' })).not.toEqual([]);
    const { stageCode: _s, ...noCode } = base;
    void _s;
    expect(DietStageEntrySchema.safeParse(noCode).success).toBe(false);
    const { direction: _d, ...noDirection } = base;
    void _d;
    expect(DietStageEntrySchema.safeParse(noDirection).success).toBe(false);
    expect(issues({ startedAt: '2026-10-18' })).not.toEqual([]);
  });
});

describe('golden export v1-stage-history.json', () => {
  it('parses: includes a regress, a same-stage repeat and a tombstone', () => {
    const envelope = ExportEnvelopeV1Schema.parse(fixture);
    const entries = envelope.tables.dietStageEntries;
    expect(entries.some((e) => e.direction === 'regress')).toBe(true);
    expect(entries.filter((e) => e.stageCode === 'soft' && e.deletedAt === undefined)).toHaveLength(2);
    expect(entries.some((e) => e.deletedAt !== undefined)).toBe(true);
    expect(entries.filter((e) => e.deletedAt === undefined && e.endedAt === undefined)).toHaveLength(1);
  });
});
