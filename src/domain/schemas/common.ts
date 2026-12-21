// Primitive types and common entity fields (DATA_MODEL §1.1–1.2). Pure: zod only.
import { z } from 'zod';

export const Uuid = z.string().uuid();

/** ISO 8601 UTC instant with milliseconds and `Z` suffix, e.g. `2026-10-24T13:05:00.000Z`. */
export const Instant = z.string().datetime({ offset: false, precision: 3 });

const LOCAL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  return [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0;
}

/** True when `value` is `YYYY-MM-DD` and names a real calendar date. */
export function isValidLocalDate(value: string): boolean {
  const match = LOCAL_DATE_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

/** Calendar date in the user's zone, `YYYY-MM-DD` (ADR-0008). */
export const LocalDate = z
  .string()
  .regex(LOCAL_DATE_PATTERN, 'Expected YYYY-MM-DD')
  .refine(isValidLocalDate, 'Not a valid calendar date');

/** True when `Intl` accepts `value` as an IANA time zone. */
export function isValidIanaTz(value: string): boolean {
  if (value.trim() === '') return false;
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const IanaTz = z.string().refine(isValidIanaTz, 'Not a valid IANA time zone');

export const Score10 = z.number().int().min(0).max(10);

/** Lowercase code from a reference list (ADR-0013). */
export const Code = z.string().regex(/^[a-z0-9_.:-]+$/);

/** Text limits (DATA_MODEL §1.1): all trimmed. */
export const TEXT_LIMITS = { name: 120, notes: 2000, message: 600 } as const;

export const limitedText = (max: number) => z.string().trim().min(1).max(max);
export const NameText = limitedText(TEXT_LIMITS.name);
export const NotesText = limitedText(TEXT_LIMITS.notes);
export const MessageText = limitedText(TEXT_LIMITS.message);

/** Common fields on every user-data entity (DATA_MODEL §1.2). Strict: unknown keys are rejected. */
export const BaseEntitySchema = z
  .object({
    id: Uuid,
    createdAt: Instant,
    updatedAt: Instant,
    tz: IanaTz,
    deletedAt: Instant.optional(),
    schemaVersion: z.number().int().min(1),
  })
  .strict();

export type BaseEntity = z.infer<typeof BaseEntitySchema>;
export type InstantString = z.infer<typeof Instant>;
export type LocalDateString = z.infer<typeof LocalDate>;
