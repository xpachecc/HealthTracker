import type { Alert } from '../../../domain/schemas/alert';

/** "Today 12:40 PM" / "Oct 23" style stamp in the alert's own zone. */
export function alertWhen(alert: Alert, now: Date, locale: string): string {
  const day = (d: Date) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: alert.tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
      d,
    );
  const created = new Date(alert.createdAt);
  if (day(created) === day(now)) {
    return new Intl.DateTimeFormat(locale, { timeZone: alert.tz, hour: 'numeric', minute: '2-digit' }).format(created);
  }
  return new Intl.DateTimeFormat(locale, { timeZone: alert.tz, month: 'short', day: 'numeric' }).format(created);
}

/** The related meal for a stage note (`meal_item` → its parent meal). */
export function relatedMealId(alert: Alert): string | undefined {
  if (alert.relatedType === 'meal_item') return alert.relatedParentId;
  if (alert.relatedType === 'meal') return alert.relatedId;
  return undefined;
}
