// Which days the Journal lists (spec 016 FR-1, FR-3). Pure.
import type { LocalDateString } from '../schemas/common';

export interface DayPage {
  /** Today first, then the other days with entries, newest first. */
  dates: LocalDateString[];
  /** True when older days are left for "Show earlier days". */
  more: boolean;
}

/**
 * Merges each source's newest dates. Every source must return up to `limit + 1` dates, so `more` is known. Today is
 * always listed, first. A date after today can exist after travelling west, and is kept (E5).
 */
export function mergeDays(sources: readonly (readonly string[])[], today: LocalDateString, limit: number): DayPage {
  const others = [...new Set(sources.flat())].filter((date) => date !== today).sort((a, b) => b.localeCompare(a));
  const dates = [today, ...others];
  return { dates: dates.slice(0, limit), more: dates.length > limit };
}

/** The calendar day `days` after `date` (negative: before). */
export function addDays(date: LocalDateString, days: number): LocalDateString {
  const shifted = new Date(`${date}T00:00:00.000Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}
