// "Last backup: <relative date>" (spec 007 AC4, UX §6.12): from `meta.lastExportAt` (successful JSON exports only),
// as calendar days in the device zone. Informational text only (D15): no badge, no warning colour.
import { useLiveQuery } from 'dexie-react-hooks';
import { useServices } from '../../../app/providers';
import { calendarDaysBetween } from '../../../domain/dates/day-diff';
import { localDateOf } from '../../../domain/dates/local-date';
import { useToday } from '../../_shared';
import { dataTransferStrings as s } from '../strings';

/** "today" / "yesterday" / "N days ago" for `instant` seen from `today` in `tz`. */
export function relativeDayLabel(instant: string, today: string, tz: string): string {
  const days = Math.max(0, calendarDaysBetween(localDateOf(instant, tz), today));
  if (days === 0) return s.relative.today;
  if (days === 1) return s.relative.yesterday;
  return s.relative.daysAgo(days);
}

/** The "Last backup: …" line, or `undefined` before the first successful JSON export. */
export function useLastBackupLine(): string | undefined {
  const { repos, clock } = useServices();
  const today = useToday();
  const lastExportAt = useLiveQuery(() => repos.meta.get('lastExportAt'), [repos.meta]);
  return lastExportAt === undefined ? undefined : s.lastBackup(relativeDayLabel(lastExportAt, today, clock.tz()));
}
