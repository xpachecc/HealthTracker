import type { DayCounterValues } from '../../../domain/profile/day-counters';
import { profileStrings } from '../strings';

/** "Day 12 since surgery · Day 7 at home"; `undefined` when no counter is shown (no placeholder text, AC26). */
export function dayCountersLine(values: DayCounterValues): string | undefined {
  const s = profileStrings.counters;
  const parts = [
    values.sinceSurgery !== undefined ? s.sinceSurgery(values.sinceSurgery) : undefined,
    values.atHome !== undefined ? s.atHome(values.atHome) : undefined,
  ].filter((part): part is string => part !== undefined);
  return parts.length > 0 ? parts.join(s.separator) : undefined;
}
