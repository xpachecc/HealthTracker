// "Your profile" row summary on /more (spec 002 AC36): `<procedure short> · surgery <Mon D> · <no ostomy|colostomy|
// ileostomy[ (temporary)]>`, omitting unknown parts. Returns structured parts; the profile feature renders labels from
// `strings.ts` and formats the date (ADR-0013).
import { procedureReference } from '../reference/procedures';
import type { LocalDateString } from '../schemas/common';
import type { OstomyType, PatientProfile } from '../schemas/patient-profile';

export type ProfileSummaryPart =
  | { kind: 'procedure'; shortKey: string }
  | { kind: 'surgery'; date: LocalDateString }
  | { kind: 'ostomy'; ostomy: OstomyType; temporary: boolean };

type SummaryFields = Pick<PatientProfile, 'procedureType' | 'surgeryDate' | 'ostomy' | 'ostomyTemporary'>;

export function profileSummary(profile: SummaryFields | undefined): ProfileSummaryPart[] {
  if (profile === undefined) return [];
  const parts: ProfileSummaryPart[] = [];
  if (profile.procedureType !== undefined) {
    parts.push({ kind: 'procedure', shortKey: procedureReference(profile.procedureType).shortKey });
  }
  if (profile.surgeryDate !== undefined) parts.push({ kind: 'surgery', date: profile.surgeryDate });
  if (profile.ostomy !== undefined) {
    parts.push({ kind: 'ostomy', ostomy: profile.ostomy, temporary: profile.ostomy !== 'none' && profile.ostomyTemporary === true });
  }
  return parts;
}
