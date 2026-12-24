// Surgery fields shared by /setup/surgery and /more/profile (spec 002 AC3–AC6, AC33).
import { PROCEDURE_CODES, type Procedure } from '../../../domain/reference/procedures';
import { PROFILE_DATE_ISSUES, validateProfileAgainstToday } from '../../../domain/profile/validate';
import { PROFILE_LIMITS, type PatientProfile } from '../../../domain/schemas/patient-profile';
import { SegmentedControl } from '../../../ui/SegmentedControl';
import { profileStrings as s } from '../strings';
import { LocalDateField } from './LocalDateField';
import { TextField } from './TextField';
import { fieldGroupClass, flushTextButtonClass, labelClass, metaClass } from '../../../ui/classes';

export interface SurgeryValues {
  procedureType?: Procedure;
  procedureOther: string;
  surgeryDate: string;
  dischargeDate: string;
}
export type SurgeryErrors = Partial<Record<'procedureOther' | 'surgeryDate' | 'dischargeDate', string>>;

export function surgeryValuesFrom(profile: PatientProfile | null): SurgeryValues {
  return {
    procedureType: profile?.procedureType,
    procedureOther: profile?.procedureOther ?? '',
    surgeryDate: profile?.surgeryDate ?? '',
    dischargeDate: profile?.dischargeDate ?? '',
  };
}

const orUndefined = (value: string) => (value.trim() === '' ? undefined : value.trim());

/** Blocking checks before Next/Save (AC4–AC6). Empty object = valid. */
export function surgeryErrors(values: SurgeryValues, today: string): SurgeryErrors {
  const errors: SurgeryErrors = {};
  if (values.procedureType === 'other' && values.procedureOther.trim() === '') errors.procedureOther = s.errors.procedureOtherRequired;
  const issues = validateProfileAgainstToday(
    { surgeryDate: orUndefined(values.surgeryDate), dischargeDate: orUndefined(values.dischargeDate) },
    today,
  );
  if (issues.includes(PROFILE_DATE_ISSUES.surgeryAfterToday)) errors.surgeryDate = s.errors.surgeryAfterToday;
  if (issues.includes(PROFILE_DATE_ISSUES.dischargeBeforeSurgery)) errors.dischargeDate = s.errors.dischargeBeforeSurgery;
  return errors;
}

/** Profile patch for the surgery fields; an emptied field becomes `undefined` (removed). */
export function surgeryPatch(values: SurgeryValues) {
  return {
    procedureType: values.procedureType,
    procedureOther: values.procedureType === 'other' ? orUndefined(values.procedureOther) : undefined,
    surgeryDate: orUndefined(values.surgeryDate),
    dischargeDate: orUndefined(values.dischargeDate),
  };
}

export interface SurgeryFieldsProps {
  values: SurgeryValues;
  onChange(values: SurgeryValues): void;
  errors: SurgeryErrors;
  today: string;
  focusSurgeryDate?: boolean;
}

export function SurgeryFields({ values, onChange, errors, today, focusSurgeryDate = false }: SurgeryFieldsProps) {
  const set = (patch: Partial<SurgeryValues>) => onChange({ ...values, ...patch });
  return (
    <>
      <div className={fieldGroupClass}>
        <p className={labelClass} aria-hidden="true">
          {s.surgery.procedure}
        </p>
        <SegmentedControl
          label={s.surgery.procedure}
          options={PROCEDURE_CODES.map((code) => ({ value: code, label: s.procedure.short[code] }))}
          value={values.procedureType}
          onChange={(procedureType) => set({ procedureType })}
        />
        {values.procedureType !== undefined && values.procedureType !== 'other' && (
          <p className={metaClass}>{s.procedure.name[values.procedureType]}</p>
        )}
        {values.procedureType !== undefined && (
          // The chips can't be unselected; Clear removes the optional procedure (review 002 #4).
          <button
            type="button"
            className={flushTextButtonClass}
            aria-label={s.surgery.clearProcedureLabel}
            onClick={() => set({ procedureType: undefined, procedureOther: '' })}
          >
            {s.surgery.clearProcedure}
          </button>
        )}
      </div>
      {values.procedureType === 'other' && (
        <TextField
          label={s.surgery.procedureName}
          value={values.procedureOther}
          onChange={(procedureOther) => set({ procedureOther })}
          maxLength={PROFILE_LIMITS.procedureOther}
          error={errors.procedureOther}
        />
      )}
      <LocalDateField
        label={s.surgery.surgeryDate}
        value={values.surgeryDate}
        onChange={(surgeryDate) => set({ surgeryDate })}
        max={today}
        error={errors.surgeryDate}
        focusOnMount={focusSurgeryDate}
      />
      <LocalDateField
        label={s.surgery.dischargeDate}
        value={values.dischargeDate}
        onChange={(dischargeDate) => set({ dischargeDate })}
        error={errors.dischargeDate}
      />
    </>
  );
}
