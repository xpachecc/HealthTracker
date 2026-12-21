// Constraint suggestion chips for allergies / intolerances / preferences (spec 002 AC12–AC13, ADR-0013). The stored
// value is the code; labels come from `features/profile/strings.ts` by `labelKey`.
export const CONSTRAINT_LISTS = ['allergies', 'intolerances', 'preferences'] as const;
export type ConstraintList = (typeof CONSTRAINT_LISTS)[number];

export const CONSTRAINT_SUGGESTION_CODES = [
  'lactose',
  'gluten',
  'spicy',
  'caffeine',
  'alcohol',
  'peanuts',
  'shellfish',
  'vegetarian',
  'vegan',
] as const;
export type ConstraintSuggestionCode = (typeof CONSTRAINT_SUGGESTION_CODES)[number];

export interface ConstraintSuggestion {
  code: ConstraintSuggestionCode;
  /** The list this suggestion typically belongs to. All nine chips are offered under every list (AC12). */
  list: ConstraintList;
  labelKey: string;
}

const TYPICAL_LIST: Record<ConstraintSuggestionCode, ConstraintList> = {
  lactose: 'intolerances',
  gluten: 'intolerances',
  spicy: 'intolerances',
  caffeine: 'intolerances',
  alcohol: 'intolerances',
  peanuts: 'allergies',
  shellfish: 'allergies',
  vegetarian: 'preferences',
  vegan: 'preferences',
};

/** In chip display order (AC12). */
export const CONSTRAINT_SUGGESTIONS: readonly ConstraintSuggestion[] = CONSTRAINT_SUGGESTION_CODES.map((code) => ({
  code,
  list: TYPICAL_LIST[code],
  labelKey: `constraint.${code}`,
}));

export function isConstraintSuggestionCode(value: string): value is ConstraintSuggestionCode {
  return (CONSTRAINT_SUGGESTION_CODES as readonly string[]).includes(value);
}
