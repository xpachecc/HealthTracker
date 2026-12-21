// "Day N since surgery" / "Day N at home" (spec 002 S8, ADR-0008 rev 2). Computed on render, never stored.
import { calendarDaysBetween } from '../dates/day-diff';
import type { LocalDateString } from '../schemas/common';
import type { PatientProfile } from '../schemas/patient-profile';
import type { DayCounters } from '../schemas/settings';

export interface DayCounterValues {
  sinceSurgery?: number;
  atHome?: number;
}

/**
 * Surgery day and discharge day are Day 0. A counter is present only when its date is known, the result is ≥ 0
 * (dates after `today` are omitted), and the matching preference is on. `today` = `localDateOf(clock.now(), clock.tz())`.
 */
export function dayCounters(
  profile: Pick<PatientProfile, 'surgeryDate' | 'dischargeDate'> | undefined,
  today: LocalDateString,
  prefs: DayCounters,
): DayCounterValues {
  const result: DayCounterValues = {};
  const count = (date: LocalDateString | undefined): number | undefined => {
    if (date === undefined) return undefined;
    const days = calendarDaysBetween(date, today);
    return days >= 0 ? days : undefined;
  };
  const sinceSurgery = prefs.sinceSurgery ? count(profile?.surgeryDate) : undefined;
  const atHome = prefs.atHome ? count(profile?.dischargeDate) : undefined;
  if (sinceSurgery !== undefined) result.sinceSurgery = sinceSurgery;
  if (atHome !== undefined) result.atHome = atHome;
  return result;
}
