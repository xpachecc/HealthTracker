// Symptom reference (DATA_MODEL §2, spec 005 §Data "Symptom reference", DM-005-3/4, ADR-0013). Codes are a persistent
// contract: adding is free, renaming/removing needs a migration. Built-in codes are `<group>.<name>`; custom symptoms
// are `custom:<CustomSymptom.id>`. Labels are resolved from `features/reactions/strings.ts` by code.
import { z } from 'zod';

/** Symptom groups in UI order (spec 005 AC11). */
export const SYMPTOM_GROUP_CODES = ['upper_gi', 'lower_gi', 'pain_site', 'systemic'] as const;
export const SymptomGroup = z.enum(SYMPTOM_GROUP_CODES);
export type SymptomGroup = z.infer<typeof SymptomGroup>;

/** Built-in symptom codes, grouped and in chip order (19 codes incl. `pain_site.bleeding`, confirmed D17). */
export const SYMPTOM_CODES = [
  'upper_gi.nausea',
  'upper_gi.vomiting',
  'upper_gi.reflux',
  'upper_gi.early_fullness',
  'upper_gi.low_appetite',
  'lower_gi.bloating',
  'lower_gi.gas',
  'lower_gi.cramping',
  'lower_gi.diarrhea',
  'lower_gi.constipation',
  'lower_gi.urgency',
  'lower_gi.lars_clustering',
  'pain_site.abdominal_pain',
  'pain_site.incision_pain',
  'pain_site.bleeding',
  'systemic.fatigue',
  'systemic.dizziness',
  'systemic.dumping',
  'systemic.fever',
] as const;
export const BuiltInSymptomCode = z.enum(SYMPTOM_CODES);
export type BuiltInSymptomCode = z.infer<typeof BuiltInSymptomCode>;

/** The only built-in code that may carry `vomitCount` (DM-005-2). */
export const VOMITING_CODE = 'upper_gi.vomiting' satisfies BuiltInSymptomCode;

/** Prefix of custom symptom codes: `custom:<CustomSymptom.id>`. */
export const CUSTOM_SYMPTOM_PREFIX = 'custom:';

/** Pain locations (DM-005-4), in chip order. `stoma` is shown only with the ostomy module (AC20). */
export const PAIN_LOCATION_CODES = [
  'upper_abdomen',
  'lower_center',
  'lower_left',
  'lower_right',
  'incision',
  'stoma',
  'rectal',
  'back',
  'other',
] as const;
export const PainLocation = z.enum(PAIN_LOCATION_CODES);
export type PainLocation = z.infer<typeof PainLocation>;

const BUILT_IN = new Set<string>(SYMPTOM_CODES);

export function isBuiltInSymptomCode(code: string): code is BuiltInSymptomCode {
  return BUILT_IN.has(code);
}

/** Group of a built-in code (its `<group>.` prefix); custom codes carry no group (it lives on the CustomSymptom). */
export function builtInGroupOf(code: BuiltInSymptomCode): SymptomGroup {
  // A built-in code always starts with one of the four group codes (see SYMPTOM_CODES).
  return SymptomGroup.parse(code.slice(0, code.indexOf('.')));
}

export interface SymptomDefinition {
  code: BuiltInSymptomCode;
  group: SymptomGroup;
}

/** Built-in symptoms in chip order with their group (spec 005 §Data "Symptom reference"). */
export const SYMPTOMS: readonly SymptomDefinition[] = SYMPTOM_CODES.map((code) => ({
  code,
  group: builtInGroupOf(code),
}));

/** The four groups in UI order, each with its built-in codes in chip order (AC11; custom symptoms follow as "Yours"). */
export const SYMPTOM_GROUPS: readonly { code: SymptomGroup; symptoms: readonly BuiltInSymptomCode[] }[] =
  SYMPTOM_GROUP_CODES.map((group) => ({
    code: group,
    symptoms: SYMPTOMS.filter((symptom) => symptom.group === group).map((symptom) => symptom.code),
  }));

/** Pain locations in chip order; `ostomyOnly` = shown only when the ostomy module is enabled (AC20). */
export const PAIN_LOCATIONS: readonly { code: PainLocation; ostomyOnly: boolean }[] = PAIN_LOCATION_CODES.map(
  (code) => ({ code, ostomyOnly: code === 'stoma' }),
);

/** Built-in codes whose selection reveals "Where?" (AC20): belly pain, incision pain, bleeding. */
const LOCATION_CODES: ReadonlySet<string> = new Set<BuiltInSymptomCode>([
  'pain_site.abdominal_pain',
  'pain_site.incision_pain',
  'pain_site.bleeding',
]);

/** The fields of a custom symptom `groupOf` reads. */
export interface CustomSymptomGroupRef {
  id: string;
  group: SymptomGroup;
}

/**
 * Group of a symptom code: a built-in code's own group, or the group of the custom symptom `custom:<id>` refers to.
 * Undefined for an unknown code or a custom code whose symptom is not in `customSymptoms`.
 */
export function groupOf(code: string, customSymptoms: readonly CustomSymptomGroupRef[] = []): SymptomGroup | undefined {
  if (isBuiltInSymptomCode(code)) return builtInGroupOf(code);
  if (!code.startsWith(CUSTOM_SYMPTOM_PREFIX)) return undefined;
  const id = code.slice(CUSTOM_SYMPTOM_PREFIX.length);
  return customSymptoms.find((symptom) => symptom.id === id)?.group;
}

/** True when choosing this symptom shows the "Where?" location chips (AC20). */
export function revealsLocation(code: string): boolean {
  return LOCATION_CODES.has(code);
}

/** True when choosing this symptom shows the "How many times?" stepper (AC21). */
export function isVomiting(code: string): boolean {
  return code === VOMITING_CODE;
}
