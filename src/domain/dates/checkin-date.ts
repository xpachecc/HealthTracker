// Check-in route date resolution (spec 006 B3, AC31). Pure: "today" comes from the injected clock.
import { isValidLocalDate, type LocalDateString } from '../schemas/common';
import { calendarDaysBetween } from './day-diff';
import { localDateOf } from './local-date';

/** The parts of the application `Clock` port this needs (domain/ may not import application/). */
export interface TodaySource {
  now(): Date;
  tz(): string;
}

export interface ResolvedCheckInDate {
  /** The date the form edits. */
  date: LocalDateString;
  /** True when the param was future or invalid and the route must redirect to today's check-in (no row created). */
  redirect: boolean;
}

/**
 * `/log/checkin/:date`: a valid ISO date on or before today (no lower bound) is used as is; a future or invalid value
 * resolves to today (`localDateOf(clock.now(), clock.tz())`) with `redirect: true`.
 */
export function resolveCheckInDate(param: string | undefined, clock: TodaySource): ResolvedCheckInDate {
  const today = localDateOf(clock.now(), clock.tz());
  if (param === undefined || !isValidLocalDate(param) || calendarDaysBetween(today, param) > 0) {
    return { date: today, redirect: true };
  }
  return { date: param, redirect: false };
}
