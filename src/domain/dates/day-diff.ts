// Calendar-day difference between two LocalDate strings (ADR-0008 rev 2, spec 002 AC24–AC27). Pure: no time zone is
// involved, so DST changes and travel never shift the count.
import type { LocalDateString } from '../schemas/common';
import { isValidLocalDate } from '../schemas/common';

const MS_PER_DAY = 86_400_000;

function utcMidnight(date: LocalDateString): number {
  if (!isValidLocalDate(date)) throw new RangeError('Expected a valid YYYY-MM-DD date');
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return Date.UTC(year, month - 1, day);
}

/** Whole calendar days from `from` to `to` (negative when `to` is earlier). Same day = 0. */
export function calendarDaysBetween(from: LocalDateString, to: LocalDateString): number {
  // Both values are UTC midnights, so the difference is an exact multiple of 24 h.
  return Math.round((utcMidnight(to) - utcMidnight(from)) / MS_PER_DAY);
}
