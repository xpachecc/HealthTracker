// Ostomy fields shared by /setup/ostomy and /more/profile (spec 002 AC8–AC10, AC33).
import { useId } from 'react';
import { PROFILE_DATE_ISSUES, validateProfileAgainstToday } from '../../../domain/profile/validate';
import { OSTOMY_TYPES, type OstomyType, type PatientProfile } from '../../../domain/schemas/patient-profile';
import { SegmentedControl } from '../../../ui/SegmentedControl';
import { profileStrings as s } from '../strings';
import { LocalDateField } from './LocalDateField';
import { choiceRowClass, fieldGroupClass, labelClass, listCardClass } from '../../../ui/classes';

export interface OstomyValues {
  ostomy?: OstomyType;
  /** Unanswered = undefined (optional question, no "Not sure"). */
  temporary?: boolean;
  plannedReversalDate: string;
}
export type OstomyErrors = Partial<Record<'plannedReversalDate', string>>;

export function ostomyValuesFrom(profile: PatientProfile | null): OstomyValues {
  return {
    ostomy: profile?.ostomy,
    temporary: profile?.ostomyTemporary,
    plannedReversalDate: profile?.plannedReversalDate ?? '',
  };
}

const hasStoma = (ostomy: OstomyType | undefined) => ostomy === 'colostomy' || ostomy === 'ileostomy';

/** AC10: a planned reversal date before the surgery date blocks Next/Save. */
export function ostomyErrors(values: OstomyValues, surgeryDate: string | undefined, today: string): OstomyErrors {
  const patch = ostomyPatch(values);
  const issues = validateProfileAgainstToday({ surgeryDate, plannedReversalDate: patch.plannedReversalDate }, today);
  return issues.includes(PROFILE_DATE_ISSUES.reversalBeforeSurgery)
    ? { plannedReversalDate: s.errors.reversalBeforeSurgery }
    : {};
}

/** Profile patch; fields that no longer apply become `undefined` (removed, AC9). */
export function ostomyPatch(values: OstomyValues) {
  const temporary = hasStoma(values.ostomy) ? values.temporary : undefined;
  const reversal = temporary === true && values.plannedReversalDate !== '' ? values.plannedReversalDate : undefined;
  return { ostomy: values.ostomy, ostomyTemporary: temporary, plannedReversalDate: reversal };
}

export interface OstomyFieldsProps {
  values: OstomyValues;
  onChange(values: OstomyValues): void;
  errors: OstomyErrors;
}

export function OstomyFields({ values, onChange, errors }: OstomyFieldsProps) {
  const name = useId();
  const set = (patch: Partial<OstomyValues>) => onChange({ ...values, ...patch });
  return (
    <>
      <fieldset className="min-w-0">
        <legend className={labelClass}>{s.ostomy.heading}</legend>
        <div className={listCardClass}>
          {OSTOMY_TYPES.map((type) => (
            <label key={type} className={choiceRowClass}>
              <input
                type="radio"
                name={name}
                value={type}
                checked={values.ostomy === type}
                onChange={() => set({ ostomy: type })}
              />
              <span>{s.ostomy.options[type]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {hasStoma(values.ostomy) && (
        <div className={fieldGroupClass}>
          <p className={labelClass} aria-hidden="true">
            {s.ostomy.temporary}
          </p>
          <SegmentedControl
            label={s.ostomy.temporary}
            options={[
              { value: 'yes', label: s.ostomy.yes },
              { value: 'no', label: s.ostomy.no },
            ]}
            value={values.temporary === undefined ? undefined : values.temporary ? 'yes' : 'no'}
            onChange={(answer) => set({ temporary: answer === 'yes' })}
          />
        </div>
      )}
      {hasStoma(values.ostomy) && values.temporary === true && (
        <LocalDateField
          label={s.ostomy.reversalDate}
          value={values.plannedReversalDate}
          onChange={(plannedReversalDate) => set({ plannedReversalDate })}
          error={errors.plannedReversalDate}
        />
      )}
    </>
  );
}
