import {
  DietStageEntrySchema,
  type DietStageEntry,
  type DietStageEntryInput,
} from '../../domain/schemas/diet-stage-entry';

/** A valid synthetic DietStageEntry (open `soft` entry from 2026-10-18 local midnight in Chicago), parsed through Zod. */
export function buildDietStageEntry(overrides: Partial<DietStageEntryInput> = {}): DietStageEntry {
  return DietStageEntrySchema.parse({
    id: '6f1c2a8e-4b7d-4e2a-9c3f-1a2b3c4d5e6f',
    createdAt: '2026-10-18T15:00:00.000Z',
    updatedAt: '2026-10-18T15:00:00.000Z',
    tz: 'America/Chicago',
    schemaVersion: 1,
    stageCode: 'soft',
    startedAt: '2026-10-18T05:00:00.000Z',
    direction: 'start',
    ...overrides,
  });
}
