// Port (spec 007 B1/B2): English labels for stored codes, resolved at export time from the features' `strings.ts`
// (ADR-0013). Wired in `app/label-resolver.ts` so `application/` never imports `features/`.

/** Code vocabularies with user-facing labels used by CSV `_label` columns. */
export const LABEL_VOCABULARIES = [
  'procedure',
  'ostomy',
  'dietStage',
  'foodCategory',
  'tolerance',
  'mealType',
  'preparation',
  'unit',
  'symptom',
  'symptomGroup',
  'painLocation',
  'alertKind',
  'sleepQuality',
  'ostomyConsistency',
  'careTeamRole',
] as const;
export type LabelVocabulary = (typeof LABEL_VOCABULARIES)[number];

export interface LabelResolver {
  /** The label for `code`, or `undefined` for a code the vocabulary doesn't know (e.g. `custom:<id>` symptoms). */
  label(vocabulary: LabelVocabulary, code: string | number): string | undefined;
}
