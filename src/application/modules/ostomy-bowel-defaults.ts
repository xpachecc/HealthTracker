// Profile-derived defaults for the optional `ostomy` and `bowel` modules (spec 002 AC30, CC-8). Overrides in
// `settings.modules` win (module registry); an unanswered ostomy question counts as no ostomy.
import type { PatientProfile } from '../../domain/schemas/patient-profile';

export const hasOstomy = (profile?: Pick<PatientProfile, 'ostomy'>): boolean =>
  profile?.ostomy === 'colostomy' || profile?.ostomy === 'ileostomy';

export const ostomyDefaultEnabled = (profile: PatientProfile | undefined): boolean => hasOstomy(profile);
export const bowelDefaultEnabled = (profile: PatientProfile | undefined): boolean => !hasOstomy(profile);
