// Derives the canonical day of record from an instant and an IANA zone (ADR-0008). Uses Intl only.
import type { LocalDateString } from '../schemas/common';

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(tz: string): Intl.DateTimeFormat {
  let formatter = formatters.get(tz);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
    formatters.set(tz, formatter);
  }
  return formatter;
}

/** `YYYY-MM-DD` of `instant` as seen in time zone `tz`. */
export function localDateOf(instant: Date | string, tz: string): LocalDateString {
  const date = typeof instant === 'string' ? new Date(instant) : instant;
  if (Number.isNaN(date.getTime())) throw new RangeError('Invalid instant');
  const parts = formatterFor(tz).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes): string => {
    const value = parts.find((p) => p.type === type)?.value;
    if (value === undefined) throw new RangeError(`Missing ${type} for zone ${tz}`);
    return value;
  };
  return `${part('year')}-${part('month')}-${part('day')}`;
}
