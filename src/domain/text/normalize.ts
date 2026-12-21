// Text normalisation for case/diacritic-insensitive matching (spec 002 constraint dedupe). Pure.

/** Trims, strips diacritics and lower-cases: "  Café " → "cafe". */
export function normalize(value: string): string {
  return value.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
