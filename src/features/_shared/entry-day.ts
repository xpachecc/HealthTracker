// The Journal day an entry is being looked at or added from (spec 016 FR-8 to FR-10, FR-13). It is read from the
// address on a Journal day, and travels to forms in the router's state, so no form address changes.
import { TZDate } from '@date-fns/tz';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { localDateOf } from '../../domain/dates/local-date';
import { isValidLocalDate, type LocalDateString } from '../../domain/schemas/common';

/** Router state given to forms and details opened from a Journal day. */
export interface EntryDayState {
  day?: LocalDateString;
}

/** Router state of a Journal day after an entry was saved on another day than the one shown. */
export interface SavedElsewhereState {
  savedOn: LocalDateString;
}

const validDay = (value: unknown): LocalDateString | undefined =>
  typeof value === 'string' && isValidLocalDate(value) ? value : undefined;

export const journalDayPath = (day: LocalDateString) => `/journal/${day}`;

/** The day of a `/journal/<date>` address. */
export function dayOfPath(pathname: string): LocalDateString | undefined {
  return validDay(/^\/journal\/([^/]+)$/.exec(pathname)?.[1]);
}

/** The Journal day this screen is, or was opened from. */
export function useEntryDay(): LocalDateString | undefined {
  const { pathname, state } = useLocation();
  return dayOfPath(pathname) ?? validDay((state as EntryDayState | null)?.day);
}

/** Where a form goes when it closes: the day it was opened from, else Today. */
export const homeOf = (day: LocalDateString | undefined) => (day === undefined ? '/today' : journalDayPath(day));

/** When a new entry starts: `day` at the current clock time (FR-9), or now without a past day. */
export function startOn(day: LocalDateString | undefined, now: Date, tz: string): Date {
  if (day === undefined || day >= localDateOf(now, tz)) return now;
  const clock = new TZDate(now.getTime(), tz);
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  // Seconds are kept, so entries added one after another stay in that order.
  const start = new TZDate(year, month - 1, date, clock.getHours(), clock.getMinutes(), clock.getSeconds(), tz);
  return new Date(start.getTime());
}

/** The state for the day a form returns to: set when the entry went to another day, so the person is told where. */
export function savedElsewhere(day: LocalDateString | undefined, savedOn: string | undefined): SavedElsewhereState | null {
  return day === undefined || savedOn === undefined || savedOn === day ? null : { savedOn };
}

/**
 * A message left in the router's state, and how to dismiss it. It is read once and taken out of the history entry, so
 * coming back to the screen never shows it again.
 */
export function useMessageOnce<T>(read: (state: unknown) => T | undefined): [T | undefined, () => void] {
  const { pathname, state } = useLocation();
  const navigate = useNavigate();
  const [message, setMessage] = useState(() => read(state));
  useEffect(() => {
    if (message !== undefined) navigate(pathname, { replace: true, state: null });
    // Only when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return [message, () => setMessage(undefined)];
}

export const savedOnOf = (state: unknown) => validDay((state as SavedElsewhereState | null)?.savedOn);
