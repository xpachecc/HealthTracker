import { addDays } from '../../domain/journal/day-list';
import type { LocalDateString } from '../../domain/schemas/common';
import { appStrings } from '../strings';

/** A LocalDate formatted as a calendar date (UTC midnight + UTC zone: no shift, ADR-0008). */
export function formatDay(date: LocalDateString, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', ...options }).format(new Date(`${date}T00:00:00.000Z`));
}

/** "Fri, Oct 23", with the year when it isn't today's year. */
export function shortDay(date: LocalDateString, today: LocalDateString): string {
  const year = date.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' as const };
  return formatDay(date, { weekday: 'short', month: 'short', day: 'numeric', ...year });
}

/** "Today", "Yesterday", or the short date. */
export function dayName(date: LocalDateString, today: LocalDateString): string {
  if (date === today) return appStrings.journal.today;
  return date === addDays(today, -1) ? appStrings.journal.yesterday : shortDay(date, today);
}
