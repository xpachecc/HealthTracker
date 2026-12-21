// PatientProfile singleton repository (spec 002, DATA_MODEL §3.1). Writes go through the base repository (stamps
// metadata, one change row per write); callers are ProfileService only.
import { PATIENT_PROFILE_ID, PatientProfileSchema, type PatientProfile } from '../../domain/schemas/patient-profile';
import type { ProfileRepository } from '../types';
import type { RepositoryContext } from './base-repository';
import { DexieSingletonRepository } from './singleton-repository';

export const PROFILE_SCHEMA_VERSION = 1;

export class DexieProfileRepository extends DexieSingletonRepository<PatientProfile> implements ProfileRepository {
  constructor(ctx: RepositoryContext) {
    super(ctx, { table: 'profile', schema: PatientProfileSchema, schemaVersion: PROFILE_SCHEMA_VERSION }, PATIENT_PROFILE_ID);
  }
}
