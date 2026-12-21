// Display dates for the data screen: "Oct 26, 2026" in the device zone (instants) or as written (LocalDates).
const formatter = (timeZone: string) =>
  new Intl.DateTimeFormat('en-US', { timeZone, month: 'short', day: 'numeric', year: 'numeric' });

/** An instant shown as its calendar date in `tz`. */
export function displayInstantDate(instant: string, tz: string): string {
  return formatter(tz).format(new Date(instant));
}

/** A `YYYY-MM-DD` LocalDate shown as written (no zone shift). */
export function displayLocalDate(date: string): string {
  return formatter('UTC').format(new Date(`${date}T00:00:00.000Z`));
}
