// Clock-dependent profile validation (spec 002 AC5, AC6, AC10; DATA_MODEL §3.1 `surgeryDate ≤ today`). Pure: `today`
// is `localDateOf(clock.now(), clock.tz())`, passed in by the caller.
import type { LocalDateString } from '../schemas/common';
import { PROFILE_ISSUES, type PatientProfile } from '../schemas/patient-profile';

export const PROFILE_DATE_ISSUES = {
  surgeryAfterToday: 'profile.surgeryDate.afterToday',
  dischargeBeforeSurgery: PROFILE_ISSUES.dischargeBeforeSurgery,
  reversalBeforeSurgery: PROFILE_ISSUES.reversalBeforeSurgery,
} as const;
export type ProfileDateIssue = (typeof PROFILE_DATE_ISSUES)[keyof typeof PROFILE_DATE_ISSUES];

type DateFields = Pick<PatientProfile, 'surgeryDate' | 'dischargeDate' | 'plannedReversalDate'>;

/** Error codes, in field order (surgery, discharge, reversal); empty when the dates are acceptable. */
export function validateProfileAgainstToday(input: Partial<DateFields>, today: LocalDateString): ProfileDateIssue[] {
  const issues: ProfileDateIssue[] = [];
  const { surgeryDate, dischargeDate, plannedReversalDate } = input;
  // LocalDate strings are YYYY-MM-DD, so string order is calendar order.
  if (surgeryDate !== undefined && surgeryDate > today) issues.push(PROFILE_DATE_ISSUES.surgeryAfterToday);
  if (surgeryDate !== undefined && dischargeDate !== undefined && dischargeDate < surgeryDate) {
    issues.push(PROFILE_DATE_ISSUES.dischargeBeforeSurgery);
  }
  if (surgeryDate !== undefined && plannedReversalDate !== undefined && plannedReversalDate < surgeryDate) {
    issues.push(PROFILE_DATE_ISSUES.reversalBeforeSurgery);
  }
  return issues;
}
