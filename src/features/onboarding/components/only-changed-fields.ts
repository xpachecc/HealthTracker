import type { PatientProfile } from '../../../domain/schemas/patient-profile';

/**
 * Keeps patch keys that have a value or that the stored profile has (an `undefined` value then removes the field), so
 * an untouched empty field is not sent at all.
 */
export function onlyChangedFields<P extends object>(patch: P, profile: PatientProfile | null): Partial<P> {
  return Object.fromEntries(
    Object.entries(patch).filter(([key, value]) => value !== undefined || profile?.[key as keyof PatientProfile] !== undefined),
  ) as Partial<P>;
}
