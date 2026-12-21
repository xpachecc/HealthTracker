import {
  CareTeamMemberSchema,
  PATIENT_PROFILE_ID,
  PatientProfileSchema,
  type CareTeamMember,
  type CareTeamMemberInput,
  type PatientProfile,
  type PatientProfileInput,
} from '../../domain/schemas/patient-profile';

/** A valid PatientProfile row, parsed through the real schema (testing.md: factories parse through Zod). */
export function buildProfile(overrides: Partial<PatientProfileInput> = {}): PatientProfile {
  return PatientProfileSchema.parse({
    id: PATIENT_PROFILE_ID,
    createdAt: '2026-10-20T09:00:00.000Z',
    updatedAt: '2026-10-20T09:00:00.000Z',
    tz: 'America/Chicago',
    schemaVersion: 1,
    ...overrides,
  });
}

/** A valid synthetic CareTeamMember, parsed through the real schema. */
export function buildCareTeamMember(overrides: Partial<CareTeamMemberInput> = {}): CareTeamMember {
  return CareTeamMemberSchema.parse({
    id: '3b241101-e2bb-4255-8caf-4136c566a962',
    name: 'Dr. A. Rivera',
    role: 'surgeon',
    phone: '555-0100',
    ...overrides,
  });
}
