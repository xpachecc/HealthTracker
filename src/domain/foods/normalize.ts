// Food name normalization (spec 004 §B5, §B8; ADR-0007). Pure. `nameKey` is indexed and drives food identity, so
// changing `normalizeName` changes stored keys and needs a migration.

/**
 * NFKD, lower-case, strip diacritics and punctuation, collapse spaces: "Chicken Broth, clear" → "chicken broth clear".
 * Punctuation and symbol characters are removed (not replaced by a space): "Pulp-free" → "pulpfree".
 */
export function normalizeName(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[\p{P}\p{S}]/gu, '')
    .replace(/\s+/gu, ' ')
    .trim();
}

/** Strips one trailing "s" when the word is longer than 3 characters: "peanuts" → "peanut", "gas" → "gas". */
export function singular(word: string): string {
  return word.length > 3 && word.endsWith('s') ? word.slice(0, -1) : word;
}
