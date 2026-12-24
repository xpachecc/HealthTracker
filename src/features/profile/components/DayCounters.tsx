import { useDayCounters } from '../hooks/useDayCounters';
import { dayCountersLine } from './day-counters-line';
import { metaClass } from '../../../ui/classes';

/** Today header: "Day 12 since surgery · Day 7 at home" (AC24–AC29); nothing when no counter applies. */
export function DayCounters() {
  const line = dayCountersLine(useDayCounters());
  return line === undefined ? null : <p className={`${metaClass} px-4 pb-3.5`}>{line}</p>;
}
