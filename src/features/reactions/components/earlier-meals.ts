// Helpers for the "Earlier meal…" picker. No React.
import { TZDate } from '@date-fns/tz';

/** Day heading for a `YYYY-MM-DD` local date, e.g. "Fri, Oct 23" (calendar date, no zone shift — ADR-0008). */
export function dayHeading(localDate: string, locale: string): string {
  const [year = 0, month = 1, day = 1] = localDate.split('-').map(Number);
  return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }).format(
    new Date(Date.UTC(year, month - 1, day)),
  );
}

/** First instant after the local date `date` in `tz` (exclusive bound that includes the whole day). */
export function endOfLocalDate(date: string, tz: string): string {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return new Date(new TZDate(year, month - 1, day + 1, 0, 0, tz).getTime()).toISOString();
}
