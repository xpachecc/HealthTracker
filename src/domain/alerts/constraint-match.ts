// Diet-constraint match (spec 004 §B8, AC22, AC23; resolves grill Q5). Pure. Matches the profile's allergies,
// intolerances and preferences against a food's tags and normalized name. Informative only. Each constraint is tried as
// typed and in its singular form (user decision 2026-10-25).
import type { ConstraintList } from '../reference/constraint-suggestions';
import { constraintTags } from '../reference/constraint-tags';
import { normalizeName, singular } from '../foods/normalize';
import type { Food } from '../schemas/food';

export type ProfileConstraints = Readonly<Record<ConstraintList, readonly string[]>>;

export interface ConstraintMatch {
  list: ConstraintList;
  /** Matched entries exactly as the user stored them (original casing), in profile order. */
  constraints: string[];
}

/** Output order of the lists (and of the note sentences). */
export const CONSTRAINT_LIST_ORDER: readonly ConstraintList[] = ['allergies', 'intolerances', 'preferences'];

/** True when the words of `key` occur as a contiguous whole-word sequence in `nameKey` (food words singularized). */
function nameContains(nameKey: string, key: string): boolean {
  const words = nameKey
    .split(' ')
    .filter((w) => w !== '')
    .map(singular);
  const wanted = key.split(' ');
  for (let start = 0; start + wanted.length <= words.length; start++) {
    if (wanted.every((word, offset) => words[start + offset] === word)) return true;
  }
  return false;
}

/** The constraint as typed (normalized) and its singular form (user decision 2026-10-25, Q2 = a). */
function constraintKeys(constraint: string): string[] {
  const typed = normalizeName(constraint);
  if (typed === '') return [];
  const key = singular(typed);
  return key === typed ? [key] : [key, typed];
}

function matches(food: Pick<Food, 'tags' | 'nameKey'>, constraint: string, useName: boolean): boolean {
  return constraintKeys(constraint).some((key) => matchesKey(food, key, useName));
}

function matchesKey(food: Pick<Food, 'tags' | 'nameKey'>, key: string, useName: boolean): boolean {
  const mapped = constraintTags(key);
  // Step 1: mapped tags.
  if (mapped !== undefined && mapped.some((tag) => food.tags.includes(tag))) return true;
  // Step 2: the key itself is a tag ("tree nut" → `tree_nut`).
  if ((food.tags as readonly string[]).includes(key.replaceAll(' ', '_'))) return true;
  // Step 3: whole-word name match (not for preferences).
  return useName && nameContains(food.nameKey, key);
}

/** Matched constraints grouped by list; lists without a match are omitted. Empty profile → `[]`. */
export function matchConstraints(food: Pick<Food, 'tags' | 'nameKey'>, profile: ProfileConstraints): ConstraintMatch[] {
  const result: ConstraintMatch[] = [];
  for (const list of CONSTRAINT_LIST_ORDER) {
    const useName = list !== 'preferences';
    const matched = profile[list].filter((constraint) => matches(food, constraint, useName));
    if (matched.length > 0) result.push({ list, constraints: matched });
  }
  return result;
}
