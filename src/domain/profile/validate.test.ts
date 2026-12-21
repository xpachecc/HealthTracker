import { describe, expect, it } from 'vitest';
import { PROFILE_DATE_ISSUES, validateProfileAgainstToday } from './validate';

const today = '2026-10-24';

describe('validateProfileAgainstToday', () => {
  it('accepts no dates and valid dates', () => {
    expect(validateProfileAgainstToday({}, today)).toEqual([]);
    expect(
      validateProfileAgainstToday({ surgeryDate: '2026-10-12', dischargeDate: '2026-10-17', plannedReversalDate: '2027-01-15' }, today),
    ).toEqual([]);
  });

  it('AC6: surgery date after today', () => {
    expect(validateProfileAgainstToday({ surgeryDate: '2026-10-25' }, today)).toEqual([PROFILE_DATE_ISSUES.surgeryAfterToday]);
  });

  it('AC6: surgery date equal to today is allowed', () => {
    expect(validateProfileAgainstToday({ surgeryDate: today }, today)).toEqual([]);
  });

  it('AC5: discharge before surgery; same day or cleared discharge is allowed', () => {
    expect(validateProfileAgainstToday({ surgeryDate: '2026-10-12', dischargeDate: '2026-10-11' }, today)).toEqual([
      PROFILE_DATE_ISSUES.dischargeBeforeSurgery,
    ]);
    expect(validateProfileAgainstToday({ surgeryDate: '2026-10-12', dischargeDate: '2026-10-12' }, today)).toEqual([]);
    expect(validateProfileAgainstToday({ surgeryDate: '2026-10-12' }, today)).toEqual([]);
  });

  it('a discharge date after today is not blocked (the at-home counter is just omitted)', () => {
    expect(validateProfileAgainstToday({ surgeryDate: '2026-10-12', dischargeDate: '2026-10-30' }, today)).toEqual([]);
  });

  it('AC10: reversal before surgery; a future reversal is allowed', () => {
    expect(validateProfileAgainstToday({ surgeryDate: '2026-10-12', plannedReversalDate: '2026-10-01' }, today)).toEqual([
      PROFILE_DATE_ISSUES.reversalBeforeSurgery,
    ]);
    expect(validateProfileAgainstToday({ surgeryDate: '2026-10-12', plannedReversalDate: '2027-01-15' }, today)).toEqual([]);
  });

  it('date-order rules need both dates', () => {
    expect(validateProfileAgainstToday({ dischargeDate: '2026-10-01', plannedReversalDate: '2026-09-01' }, today)).toEqual([]);
  });

  it('reports every issue in field order', () => {
    expect(
      validateProfileAgainstToday({ surgeryDate: '2026-11-01', dischargeDate: '2026-10-20', plannedReversalDate: '2026-10-21' }, today),
    ).toEqual([
      PROFILE_DATE_ISSUES.surgeryAfterToday,
      PROFILE_DATE_ISSUES.dischargeBeforeSurgery,
      PROFILE_DATE_ISSUES.reversalBeforeSurgery,
    ]);
  });
});
