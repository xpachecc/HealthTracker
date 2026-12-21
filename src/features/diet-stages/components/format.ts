// Display helpers for stage periods (spec 003 AC7, AC15). Instants are shown in the device zone (`clock.tz()`).
import { localDateOf } from '../../../domain/dates/local-date';
import { periodDays } from '../../../domain/diet/duration';
import type { DietStageEntry } from '../../../domain/schemas/diet-stage-entry';
import { formatMonthDay } from '../../profile';
import { dietStageStrings as s } from '../strings';

/** "Oct 18" for an instant, in `tz`. */
export const monthDayOf = (instant: string, tz: string): string => formatMonthDay(localDateOf(instant, tz));

type Period = Pick<DietStageEntry, 'startedAt' | 'endedAt'>;

/** "Oct 14 – Oct 18" or "Oct 18 – now" (open entry). */
export function periodRange(entry: Period, tz: string): string {
  const start = monthDayOf(entry.startedAt, tz);
  return entry.endedAt === undefined ? s.screen.rangeOpen(start) : s.screen.range(start, monthDayOf(entry.endedAt, tz));
}

/** "6 d"; "today" for the open entry started today (spec §Behavior "Durations"). */
export function periodShort(entry: Period, now: Date, tz: string): string {
  const days = periodDays(entry, now, tz);
  return entry.endedAt === undefined && days === 0 ? s.screen.today : s.screen.durationShort(days);
}

/** "Since Oct 18 · 6 days" / "Since Oct 24 · today" for the open entry. */
export function sinceLine(entry: Period, now: Date, tz: string): string {
  const days = periodDays(entry, now, tz);
  return s.screen.since(monthDayOf(entry.startedAt, tz), days === 0 ? s.screen.today : s.screen.days(days));
}
