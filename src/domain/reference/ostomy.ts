// Ostomy output reference (spec 006 AC13, §Data "Ostomy output gap", DATA_MODEL §2, ADR-0013). Codes are a persistent
// contract and are declared with the schema (`OstomyConsistency`); this module gives the chip order. Labels (Watery ·
// Thick liquid · Paste-like · Formed) live in `features/ostomy/strings.ts`. UX names map to the codes:
// `watery` → `liquid`, `thick` → `thick_liquid`; "Bag emptied" → `ostomyOutput.emptyings`.
import { OSTOMY_CONSISTENCY_CODES, type OstomyConsistency } from '../schemas/daily-health';

export type { OstomyConsistency };

/** "Output" chips in UI order. No "Not sure" entry: the question is optional (D18). */
export const OSTOMY_CONSISTENCY_CHIPS: readonly OstomyConsistency[] = OSTOMY_CONSISTENCY_CODES;
