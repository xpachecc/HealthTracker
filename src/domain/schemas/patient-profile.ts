// PatientProfile singleton and CareTeamMember (DATA_MODEL §3.1, spec 002 §Data). Every setup step is skippable, so the
// clinical fields are optional (OQ-002-1). `surgeryDate ≤ today` needs the clock and is checked outside this static
// schema (domain/profile/validate.ts, spec 002).
import { z } from 'zod';
import { Procedure } from '../reference/procedures';
import { BaseEntitySchema, Instant, LocalDate, Uuid } from './common';

export const PATIENT_PROFILE_ID = 'patient-profile';

export { PROCEDURE_CODES, Procedure } from '../reference/procedures';

export const OSTOMY_TYPES = ['none', 'colostomy', 'ileostomy'] as const;
export const OstomyType = z.enum(OSTOMY_TYPES);
export type OstomyType = z.infer<typeof OstomyType>;

export const PROFILE_LIMITS = {
  procedureOther: 120,
  constraintEntry: 60,
  constraintList: 50,
  careTeam: 20,
  memberName: 80,
  memberRole: 60,
  phoneMin: 3,
  phoneMax: 30,
  phoneDigits: 3,
} as const;

/** Validation issue messages are stable codes; user-facing copy lives in feature `strings.ts` (ADR-0013). */
export const PROFILE_ISSUES = {
  procedureOtherRequired: 'profile.procedureOther.required',
  procedureOtherNotAllowed: 'profile.procedureOther.notAllowed',
  dischargeBeforeSurgery: 'profile.dischargeDate.beforeSurgery',
  reversalBeforeSurgery: 'profile.plannedReversalDate.beforeSurgery',
  ostomyTemporaryNotAllowed: 'profile.ostomyTemporary.notAllowed',
  reversalNotAllowed: 'profile.plannedReversalDate.notAllowed',
  phoneFormat: 'careTeam.phone.format',
  phoneDigits: 'careTeam.phone.digits',
} as const;

const PHONE_PATTERN = /^[0-9+()\-\s]+$/;

function countDigits(value: string): number {
  return value.replace(/\D/g, '').length;
}

export const CareTeamMemberSchema = z
  .object({
    id: Uuid,
    name: z.string().trim().min(1).max(PROFILE_LIMITS.memberName),
    /** Preset code (`surgeon|oncologist|nurse|dietitian|gp`) or the user's text for "Other" (OQ-002-5). */
    role: z.string().trim().min(1).max(PROFILE_LIMITS.memberRole),
    phone: z
      .string()
      .trim()
      .min(PROFILE_LIMITS.phoneMin)
      .max(PROFILE_LIMITS.phoneMax)
      .regex(PHONE_PATTERN, PROFILE_ISSUES.phoneFormat)
      .refine((value) => countDigits(value) >= PROFILE_LIMITS.phoneDigits, PROFILE_ISSUES.phoneDigits),
  })
  .strict();
export type CareTeamMember = z.infer<typeof CareTeamMemberSchema>;
export type CareTeamMemberInput = z.input<typeof CareTeamMemberSchema>;

/** One allergy / intolerance / preference entry: a suggestion code or trimmed free text, 1–60 chars. */
export const ConstraintEntry = z.string().trim().min(1).max(PROFILE_LIMITS.constraintEntry);
const ConstraintList = z.array(ConstraintEntry).max(PROFILE_LIMITS.constraintList).default([]);

/** Object shape without cross-field rules (use for `.pick()` in forms); storage uses `PatientProfileSchema`. */
export const PatientProfileObjectSchema = BaseEntitySchema.extend({
  id: z.literal(PATIENT_PROFILE_ID),
  procedureType: Procedure.optional(),
  procedureOther: z.string().trim().min(1).max(PROFILE_LIMITS.procedureOther).optional(),
  surgeryDate: LocalDate.optional(),
  dischargeDate: LocalDate.optional(),
  ostomy: OstomyType.optional(),
  ostomyTemporary: z.boolean().optional(),
  plannedReversalDate: LocalDate.optional(),
  allergies: ConstraintList,
  intolerances: ConstraintList,
  preferences: ConstraintList,
  /** Array order = display order. */
  careTeam: z.array(CareTeamMemberSchema).max(PROFILE_LIMITS.careTeam).default([]),
  onboardingCompletedAt: Instant.optional(),
}).strict();

interface ProfileRuleFields {
  procedureType?: Procedure;
  procedureOther?: string;
  surgeryDate?: string;
  dischargeDate?: string;
  ostomy?: OstomyType;
  ostomyTemporary?: boolean;
  plannedReversalDate?: string;
}

function checkProfileRules(p: ProfileRuleFields, ctx: z.RefinementCtx): void {
  const issue = (path: keyof ProfileRuleFields, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
  if (p.procedureType === 'other' && p.procedureOther === undefined) {
    issue('procedureOther', PROFILE_ISSUES.procedureOtherRequired);
  }
  if (p.procedureType !== 'other' && p.procedureOther !== undefined) {
    issue('procedureOther', PROFILE_ISSUES.procedureOtherNotAllowed);
  }
  // LocalDate strings are YYYY-MM-DD, so string order is calendar order.
  if (p.surgeryDate !== undefined && p.dischargeDate !== undefined && p.dischargeDate < p.surgeryDate) {
    issue('dischargeDate', PROFILE_ISSUES.dischargeBeforeSurgery);
  }
  if (p.surgeryDate !== undefined && p.plannedReversalDate !== undefined && p.plannedReversalDate < p.surgeryDate) {
    issue('plannedReversalDate', PROFILE_ISSUES.reversalBeforeSurgery);
  }
  if (p.ostomy === 'none' && p.ostomyTemporary !== undefined) {
    issue('ostomyTemporary', PROFILE_ISSUES.ostomyTemporaryNotAllowed);
  }
  if (p.ostomyTemporary !== true && p.plannedReversalDate !== undefined) {
    issue('plannedReversalDate', PROFILE_ISSUES.reversalNotAllowed);
  }
}

export const PatientProfileSchema = PatientProfileObjectSchema.superRefine(checkProfileRules);
export type PatientProfile = z.infer<typeof PatientProfileSchema>;
export type PatientProfileInput = z.input<typeof PatientProfileSchema>;

/**
 * Removes fields that no longer apply (spec 002 AC9): `ostomy: 'none'` drops `ostomyTemporary` and
 * `plannedReversalDate`; `ostomyTemporary` not `true` drops `plannedReversalDate`. Returns a new object.
 */
export function normalizeProfileFields<T extends ProfileRuleFields>(p: T): T {
  const result: T = { ...p };
  if (result.ostomy === 'none') delete result.ostomyTemporary;
  if (result.ostomyTemporary !== true) delete result.plannedReversalDate;
  return result;
}
