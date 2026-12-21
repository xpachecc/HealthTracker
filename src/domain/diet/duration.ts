// Length of a stage period in calendar days (spec 003 §Behavior "Durations", AC7, AC15). Pure.
import { calendarDaysBetween } from '../dates/day-diff';
import { localDateOf } from '../dates/local-date';
import type { DietStageEntry } from '../schemas/diet-stage-entry';

/** Calendar days from the start's local date to the end's (or now's, for the open entry) in `tz`; same day = 0. */
export function periodDays(entry: Pick<DietStageEntry, 'startedAt' | 'endedAt'>, now: Date, tz: string): number {
  return calendarDaysBetween(localDateOf(entry.startedAt, tz), localDateOf(entry.endedAt ?? now, tz));
}
