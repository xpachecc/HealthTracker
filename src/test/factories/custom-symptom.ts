import { CustomSymptomSchema, type CustomSymptom, type CustomSymptomInput } from '../../domain/schemas/custom-symptom';

/** A valid synthetic CustomSymptom ("Gurgling", Lower GI), parsed through the real schema. */
export function buildCustomSymptom(overrides: Partial<CustomSymptomInput> = {}): CustomSymptom {
  return CustomSymptomSchema.parse({
    id: '6f5e4d3c-2b1a-4098-8776-655443322110',
    createdAt: '2026-10-24T18:50:00.000Z',
    updatedAt: '2026-10-24T18:50:00.000Z',
    tz: 'America/Chicago',
    schemaVersion: 1,
    name: 'Gurgling',
    nameKey: 'gurgling',
    group: 'lower_gi',
    ...overrides,
  });
}
