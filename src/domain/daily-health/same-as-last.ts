// "Same as last" sleep (spec 006 B8, AC8). Pure: day membership by `localDate` only.
import { calendarDaysBetween } from '../dates/day-diff';
import type { LocalDateString } from '../schemas/common';
import type { DailyHealth } from '../schemas/daily-health';

/** How far back "Same as last" looks: `localDate ≥ D − 7`. */
export const SAME_AS_LAST_LOOKBACK_DAYS = 7;

export type SleepRow = Pick<DailyHealth, 'localDate' | 'sleepHours' | 'deletedAt'>;

/**
 * The most recent live row with `D − 7 ≤ localDate < D` that has `sleepHours`, as `{ localDate, sleepHours }`, or
 * undefined (the chip is hidden).
 */
export function sameAsLastSleep(
  rows: readonly SleepRow[],
  date: LocalDateString,
): { localDate: LocalDateString; sleepHours: number } | undefined {
  let best: { localDate: LocalDateString; sleepHours: number } | undefined;
  for (const row of rows) {
    if (row.deletedAt !== undefined || row.sleepHours === undefined) continue;
    const daysBefore = calendarDaysBetween(row.localDate, date);
    if (daysBefore < 1 || daysBefore > SAME_AS_LAST_LOOKBACK_DAYS) continue;
    if (best === undefined || row.localDate > best.localDate) {
      best = { localDate: row.localDate, sleepHours: row.sleepHours };
    }
  }
  return best;
}
