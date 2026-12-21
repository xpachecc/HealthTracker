// Display helpers for a saved symptom entry (spec 005 AC38). No React.
import { SYMPTOM_CODES } from '../../../domain/reference/symptoms';
import type { CustomSymptom } from '../../../domain/schemas/custom-symptom';
import type { Meal } from '../../../domain/schemas/meal';
import type { Reaction } from '../../../domain/schemas/reaction';
import { mealStrings } from '../../meals';
import { reactionStrings as s } from '../strings';

/** Label of a stored symptom code (hidden symptoms still show their label, AC16). */
export function storedSymptomLabel(code: string, customs: readonly CustomSymptom[]): string {
  if (code.startsWith('custom:')) return customs.find((custom) => `custom:${custom.id}` === code)?.name ?? '';
  return (s.symptom as Record<string, string>)[code] ?? '';
}

const order = (code: string) => {
  const index = (SYMPTOM_CODES as readonly string[]).indexOf(code);
  return index === -1 ? SYMPTOM_CODES.length : index;
};

/** Live members of one entry in reference order (built-ins first, then custom). */
export function orderedMembers(members: readonly Reaction[]): Reaction[] {
  return [...members].sort((a, b) => order(a.symptomCode) - order(b.symptomCode));
}

/**
 * Row copy (AC38): "Bloating · 4/10 · after Lunch", "… · not food-related", a group "Bloating, Gas · 4/10 · …" (the
 * highest severity of the entry). Linked meals are named newest first; when every linked meal was deleted, "Meal
 * deleted".
 */
export function entryRowText(
  members: readonly Reaction[],
  liveMeals: ReadonlyMap<string, Pick<Meal, 'mealType' | 'eatenAt'>>,
  customs: readonly CustomSymptom[],
): string {
  const ordered = orderedMembers(members);
  const first = ordered[0];
  if (first === undefined) return '';
  const symptoms = ordered.map((member) => storedSymptomLabel(member.symptomCode, customs)).join(', ');
  const severity = Math.max(...ordered.map((member) => member.severity));
  return s.entry.row(symptoms, severity, linkText(first, liveMeals));
}

function linkText(reaction: Reaction, liveMeals: ReadonlyMap<string, Pick<Meal, 'mealType' | 'eatenAt'>>): string {
  if (reaction.notFoodRelated) return s.entry.notFoodRelated;
  const meals = reaction.mealIds
    .flatMap((id) => {
      const meal = liveMeals.get(id);
      return meal === undefined ? [] : [meal];
    })
    .sort((a, b) => b.eatenAt.localeCompare(a.eatenAt));
  if (meals.length === 0) return s.entry.mealDeleted;
  return s.entry.after(meals.map((meal) => mealStrings.mealType[meal.mealType]).join(', '));
}

/** Groups reactions into entries (by `entryGroupId`; ungrouped rows stand alone), newest first. */
export function groupEntries(reactions: readonly Reaction[]): Reaction[][] {
  const groups = new Map<string, Reaction[]>();
  for (const reaction of reactions) {
    const key = reaction.entryGroupId ?? reaction.id;
    const list = groups.get(key);
    if (list === undefined) groups.set(key, [reaction]);
    else list.push(reaction);
  }
  return [...groups.values()].sort((a, b) => (b[0]?.observedAt ?? '').localeCompare(a[0]?.observedAt ?? ''));
}
