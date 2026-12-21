import { dayCounters, type DayCounterValues } from '../../../domain/profile/day-counters';
import { useToday } from '../../_shared';
import { useSettings } from '../../settings';
import { useProfile } from './useProfile';

/** "Day N since surgery" / "Day N at home" values for today (spec 002 S8); empty while loading or unknown. */
export function useDayCounters(): DayCounterValues {
  const profile = useProfile();
  const settings = useSettings();
  const today = useToday();
  if (!profile || !settings) return {};
  return dayCounters(profile, today, settings.dayCounters);
}
