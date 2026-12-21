// Adding an allergy / intolerance / preference entry (spec 002 AC12–AC13). Pure.
import { isConstraintSuggestionCode } from '../reference/constraint-suggestions';
import { PROFILE_LIMITS } from '../schemas/patient-profile';
import { normalize } from '../text/normalize';

export type AddConstraintError = 'duplicate' | 'max' | 'length';
export type AddConstraintResult = { ok: true; list: string[] } | { ok: false; error: AddConstraintError };

/**
 * Returns a new list with `value` appended, or why it can't be added. A value that normalises to a suggestion code
 * (a tapped chip, or the same word typed) is stored as the code; anything else is stored as trimmed free text.
 * Checks, in order: 1–60 chars (`length`), case/diacritic-insensitive duplicate within the list (`duplicate`),
 * at most 50 entries (`max`).
 */
export function addConstraint(list: readonly string[], value: string): AddConstraintResult {
  const trimmed = value.trim();
  if (trimmed.length < 1 || trimmed.length > PROFILE_LIMITS.constraintEntry) return { ok: false, error: 'length' };
  const key = normalize(trimmed);
  if (list.some((entry) => normalize(entry) === key)) return { ok: false, error: 'duplicate' };
  if (list.length >= PROFILE_LIMITS.constraintList) return { ok: false, error: 'max' };
  const stored = isConstraintSuggestionCode(key) ? key : trimmed;
  return { ok: true, list: [...list, stored] };
}
