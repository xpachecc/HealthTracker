// Date → instant rule for stage starts (spec 003 §Behavior "Date → instant", AC12, AC14, AC19). Pure: the caller passes
// `now` and the zone from the injected Clock.
import { TZDate } from '@date-fns/tz';
import { localDateOf } from '../dates/local-date';
import { isValidLocalDate, type InstantString, type LocalDateString } from '../schemas/common';

export type StartInstantResult = { ok: true; instant: InstantString } | { ok: false; reason: 'future' };

/**
 * First existing instant of local day `date` in `tz`: 00:00, or — when 00:00 is skipped by a DST change — the first
 * valid instant after the gap (`TZDate` resolves a non-existent wall time forward).
 */
export function firstInstantOfLocalDay(date: LocalDateString, tz: string): InstantString {
  if (!isValidLocalDate(date)) throw new RangeError('Expected a valid YYYY-MM-DD date');
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return new Date(new TZDate(year, month - 1, day, tz).getTime()).toISOString();
}

/** Today → `now`; a past date → its first instant in `tz`; a future date → invalid. */
export function startInstantFor(date: LocalDateString, now: Date, tz: string): StartInstantResult {
  if (!isValidLocalDate(date)) throw new RangeError('Expected a valid YYYY-MM-DD date');
  const today = localDateOf(now, tz);
  // LocalDate strings are YYYY-MM-DD, so string order is calendar order.
  if (date > today) return { ok: false, reason: 'future' };
  if (date === today) return { ok: true, instant: now.toISOString() };
  return { ok: true, instant: firstInstantOfLocalDay(date, tz) };
}

/**
 * Edit variant (AC19): when `date` equals the entry's current start date (as seen in `tz`), the existing instant is
 * kept; otherwise the `startInstantFor` rule applies.
 */
export function editStartInstantFor(
  date: LocalDateString,
  currentStartedAt: InstantString,
  now: Date,
  tz: string,
): StartInstantResult {
  if (!isValidLocalDate(date)) throw new RangeError('Expected a valid YYYY-MM-DD date');
  if (date === localDateOf(currentStartedAt, tz)) return { ok: true, instant: currentStartedAt };
  return startInstantFor(date, now, tz);
}
