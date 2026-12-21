// Display formatting for profile values. LocalDates are formatted as calendar dates (no zone conversion, ADR-0008).
import type { ProfileSummaryPart } from '../../../domain/profile/summary';
import { profileStrings } from '../strings';

const monthDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** `2026-10-12` → "Oct 12". */
export function formatMonthDay(localDate: string): string {
  const [year, month, day] = localDate.split('-').map(Number) as [number, number, number];
  return monthDay.format(new Date(Date.UTC(year, month - 1, day)));
}

/** "LAR · surgery Oct 12 · no ostomy" from the domain summary parts (AC36); `undefined` when nothing is known. */
export function summaryLine(parts: ProfileSummaryPart[]): string | undefined {
  const s = profileStrings.more.summary;
  const text = parts.map((part) => {
    if (part.kind === 'procedure') {
      const code = part.shortKey.split('.')[1] as keyof typeof profileStrings.procedure.short;
      return profileStrings.procedure.short[code];
    }
    if (part.kind === 'surgery') return s.surgery(formatMonthDay(part.date));
    const label = s.ostomy[part.ostomy];
    return part.temporary ? s.temporary(label) : label;
  });
  return text.length > 0 ? text.join(s.separator) : undefined;
}
