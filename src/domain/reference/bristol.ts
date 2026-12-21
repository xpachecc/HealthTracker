// Bristol stool types (spec 006 B4, AC11, DATA_MODEL §2, ADR-0013). The stored value is the integer type 1–7; the
// plain-language descriptions are resolved from `features/daily-health/strings.ts` by type. There is deliberately no
// "Not sure" entry: the question is optional and is left unanswered instead (D18).

export const BRISTOL_TYPES = [1, 2, 3, 4, 5, 6, 7] as const;
export type BristolType = (typeof BRISTOL_TYPES)[number];

export function isBristolType(value: number): value is BristolType {
  return (BRISTOL_TYPES as readonly number[]).includes(value);
}
