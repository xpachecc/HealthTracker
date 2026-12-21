// Stage open at an instant / at the end of a local day (spec 003 §Behavior, AC17, AC24, AC25, AC27). Pure. Meals store
// no stage: consumers derive it from the current history, so corrections are reflected everywhere.
import { TZDate } from '@date-fns/tz';
import { endOfDay } from 'date-fns';
import { isValidLocalDate, type InstantString, type LocalDateString } from '../schemas/common';
import type { DietStageEntry } from '../schemas/diet-stage-entry';

/** The fields `stageAt` reads; full `DietStageEntry` rows satisfy it. */
export type StagePeriod = Pick<DietStageEntry, 'stageCode' | 'startedAt' | 'endedAt' | 'deletedAt'>;

function toMs(t: Date | InstantString): number {
  const ms = typeof t === 'string' ? Date.parse(t) : t.getTime();
  if (Number.isNaN(ms)) throw new RangeError('Invalid instant');
  return ms;
}

/**
 * The live entry with `startedAt ≤ t < (endedAt ?? +∞)`, or `undefined` (before the first entry, or no history).
 * Soft-deleted entries are ignored; instants are compared as UTC ms, so DST changes don't matter.
 */
export function stageAt<T extends StagePeriod>(entries: readonly T[], t: Date | InstantString): T | undefined {
  const at = toMs(t);
  const live = entries
    .filter((e) => e.deletedAt === undefined)
    .map((entry) => ({ entry, start: toMs(entry.startedAt) }))
    .sort((a, b) => a.start - b.start);
  // Binary search for the last entry starting at or before `at`.
  let lo = 0;
  let hi = live.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const candidate = live[mid];
    if (candidate === undefined) break;
    if (candidate.start <= at) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  const hit = live[found];
  if (hit === undefined) return undefined;
  const { endedAt } = hit.entry;
  return endedAt === undefined || at < toMs(endedAt) ? hit.entry : undefined;
}

/** Last instant (23:59:59.999) of local day `date` in `tz`. */
export function endOfLocalDay(date: LocalDateString, tz: string): Date {
  if (!isValidLocalDate(date)) throw new RangeError('Expected a valid YYYY-MM-DD date');
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  // Noon always exists, so the day is anchored safely even on DST-change days.
  return new Date(endOfDay(new TZDate(year, month - 1, day, 12, 0, 0, tz)).getTime());
}

/** Stage open at the end of local day `date` — or now, if that is earlier (today). Used by Journal day rows. */
export function stageOnDate<T extends StagePeriod>(
  entries: readonly T[],
  date: LocalDateString,
  tz: string,
  now: Date,
): T | undefined {
  const end = endOfLocalDay(date, tz);
  return stageAt(entries, end.getTime() < now.getTime() ? end : now);
}
