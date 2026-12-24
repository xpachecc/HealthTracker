// Care-team member form (spec 002 AC14); used by /setup/care-team and /more/care-team.
import { CareTeamMemberSchema, PROFILE_ISSUES, PROFILE_LIMITS, type CareTeamMember } from '../../../domain/schemas/patient-profile';
import { SegmentedControl } from '../../../ui/SegmentedControl';
import { profileStrings } from '../strings';
import { TextField } from './TextField';
import { cardClass, fieldErrorClass, fieldGroupClass, labelClass } from '../../../ui/classes';

const s = profileStrings.careTeam;
export const ROLE_PRESETS = ['surgeon', 'oncologist', 'nurse', 'dietitian', 'gp'] as const;
type RoleChoice = (typeof ROLE_PRESETS)[number] | 'other';

export interface MemberValues {
  name: string;
  role?: RoleChoice;
  roleOther: string;
  phone: string;
}
export type MemberErrors = Partial<Record<'name' | 'role' | 'phone', string>>;

export const EMPTY_MEMBER: MemberValues = { name: '', roleOther: '', phone: '' };

export function isMemberEmpty(values: MemberValues): boolean {
  return values.name.trim() === '' && values.role === undefined && values.roleOther.trim() === '' && values.phone.trim() === '';
}

/** Display label for a stored role: a preset's label or the user's own text. */
export function roleLabel(role: string): string {
  return (ROLE_PRESETS as readonly string[]).includes(role) ? s.roles[role as RoleChoice] : role;
}

export function memberValuesFrom(member: CareTeamMember): MemberValues {
  const preset = (ROLE_PRESETS as readonly string[]).includes(member.role);
  return { name: member.name, role: preset ? (member.role as RoleChoice) : 'other', roleOther: preset ? '' : member.role, phone: member.phone };
}

/** Name, role (preset code or "Other" text) and phone as stored (`role` holds the code or the text, OQ-002-5). */
export function memberFields(values: MemberValues) {
  return { name: values.name, role: values.role === 'other' ? values.roleOther : (values.role ?? ''), phone: values.phone };
}

/** Validates with the stored CareTeamMember schema; empty object = valid. */
export function memberErrors(values: MemberValues): MemberErrors {
  // Any valid UUID: the service assigns the real id.
  const result = CareTeamMemberSchema.safeParse({ ...memberFields(values), id: '00000000-0000-4000-8000-000000000000' });
  if (result.success) return {};
  const errors: MemberErrors = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if (field === 'name') errors.name = s.errors.name;
    if (field === 'role') errors.role = values.role === 'other' ? s.errors.roleOther : s.errors.role;
    if (field === 'phone' && errors.phone === undefined) {
      errors.phone =
        issue.message === PROFILE_ISSUES.phoneFormat ? s.errors.phoneFormat : issue.message === PROFILE_ISSUES.phoneDigits ? s.errors.phoneDigits : s.errors.phone;
    }
  }
  return errors;
}

export interface CareTeamMemberFormProps {
  values: MemberValues;
  onChange(values: MemberValues): void;
  errors: MemberErrors;
}

export function CareTeamMemberForm({ values, onChange, errors }: CareTeamMemberFormProps) {
  const set = (patch: Partial<MemberValues>) => onChange({ ...values, ...patch });
  return (
    <div className={`${cardClass} flex flex-col gap-3`}>
      <TextField label={s.name} value={values.name} onChange={(name) => set({ name })} maxLength={PROFILE_LIMITS.memberName} error={errors.name} autoComplete="off" />
      <div className={fieldGroupClass}>
        <p className={labelClass} aria-hidden="true">
          {s.role}
        </p>
        <SegmentedControl
          label={s.role}
          options={[...ROLE_PRESETS, 'other' as const].map((role) => ({ value: role, label: s.roles[role] }))}
          value={values.role}
          onChange={(role) => set({ role })}
        />
        {errors.role !== undefined && values.role !== 'other' && <p className={fieldErrorClass}>{errors.role}</p>}
      </div>
      {values.role === 'other' && (
        <TextField label={s.roleOther} value={values.roleOther} onChange={(roleOther) => set({ roleOther })} maxLength={PROFILE_LIMITS.memberRole} error={errors.role} />
      )}
      <TextField
        label={s.phone}
        type="tel"
        inputMode="tel"
        autoComplete="off"
        value={values.phone}
        onChange={(phone) => set({ phone })}
        maxLength={PROFILE_LIMITS.phoneMax}
        error={errors.phone}
      />
    </div>
  );
}
