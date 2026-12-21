// Symptom chip options (spec 005 AC11, AC15). No React.
import { normalizeName } from '../../../domain/foods/normalize';
import { SYMPTOM_GROUPS, type BuiltInSymptomCode, type SymptomGroup } from '../../../domain/reference/symptoms';
import type { CustomSymptom } from '../../../domain/schemas/custom-symptom';
import type { ReactionFormSymptom } from '../hooks/useReactionDraft';
import { reactionStrings as s } from '../strings';

export interface SymptomChipOption {
  key: string;
  label: string;
  description?: string;
  symptom: ReactionFormSymptom;
}

const customCode = (id: string) => `custom:${id}`;

/**
 * Built-in groups (UI order) then "Yours": live custom symptoms and pending new ones. Hidden codes are left out unless
 * selected (an edited entry keeps showing its own symptoms).
 */
export function symptomChipGroups(
  customs: readonly CustomSymptom[],
  hidden: readonly string[],
  selected: readonly ReactionFormSymptom[],
): { heading: string; options: SymptomChipOption[] }[] {
  const selectedCodes = new Set(selected.flatMap((symptom) => (symptom.code === undefined ? [] : [symptom.code])));
  const visible = (code: string) => !hidden.includes(code) || selectedCodes.has(code);
  const builtIn = SYMPTOM_GROUPS.map((group) => ({
    heading: s.group[group.code],
    options: group.symptoms.filter(visible).map((code) => builtInOption(code)),
  }));
  const yours: SymptomChipOption[] = [
    ...customs
      .filter((custom) => visible(customCode(custom.id)))
      .map((custom) => ({
        key: customCode(custom.id),
        label: custom.name,
        symptom: { code: customCode(custom.id) },
      })),
    ...selected.flatMap((symptom) =>
      symptom.newCustom === undefined
        ? []
        : [{ key: `new:${normalizeName(symptom.newCustom.name)}`, label: symptom.newCustom.name, symptom }],
    ),
  ];
  return [...builtIn, { heading: s.yours, options: yours }];
}

function builtInOption(code: BuiltInSymptomCode): SymptomChipOption {
  const description = (s.symptomDescription as Partial<Record<BuiltInSymptomCode, string>>)[code];
  return {
    key: code,
    label: s.symptom[code],
    ...(description !== undefined ? { description } : {}),
    symptom: { code },
  };
}

/**
 * AC15: a typed name whose key equals a built-in label or a live custom symptom selects that symptom; otherwise it
 * becomes a pending new custom symptom (created on Save).
 */
export function resolveTypedSymptom(
  name: string,
  group: SymptomGroup,
  customs: readonly CustomSymptom[],
): ReactionFormSymptom {
  const key = normalizeName(name);
  const builtIn = (Object.entries(s.symptom) as [BuiltInSymptomCode, string][]).find(
    ([, label]) => normalizeName(label) === key,
  );
  if (builtIn !== undefined) return { code: builtIn[0] };
  const custom = customs.find((symptom) => symptom.nameKey === key);
  if (custom !== undefined) return { code: customCode(custom.id) };
  return { newCustom: { name: name.trim(), group } };
}

/** Display name of a chosen symptom. */
export function symptomLabel(symptom: ReactionFormSymptom, customs: readonly CustomSymptom[]): string {
  if (symptom.newCustom !== undefined) return symptom.newCustom.name;
  const code = symptom.code ?? '';
  if (code.startsWith('custom:')) return customs.find((custom) => customCode(custom.id) === code)?.name ?? '';
  return (s.symptom as Record<string, string>)[code] ?? '';
}
