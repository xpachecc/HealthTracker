// Forbidden (AC8) outside src/db/** and src/repositories/dexie/**; allowed inside them.
// Linted at several locations by scripts/lint-boundaries.test.ts.
import Dexie from 'dexie';

export const db = Dexie;
