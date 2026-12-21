// Composition-root LabelResolver (spec 007 B1): maps each code vocabulary to the owning feature's `strings.ts` through
// the feature's public index, so `application/transfer` can label CSV columns without importing `features/`.
import type { LabelResolver, LabelVocabulary } from '../application/ports/label-resolver';
import { alertStrings } from '../features/alerts';
import { dailyHealthStrings } from '../features/daily-health';
import { dietStageStrings } from '../features/diet-stages';
import { foodStrings } from '../features/foods';
import { mealStrings } from '../features/meals';
import { ostomyStrings } from '../features/ostomy';
import { profileStrings } from '../features/profile';
import { reactionStrings } from '../features/reactions';

const VOCABULARIES: Record<LabelVocabulary, Readonly<Record<string, string>>> = {
  procedure: profileStrings.procedure.name,
  ostomy: profileStrings.ostomy.options,
  dietStage: dietStageStrings.stage.name,
  foodCategory: foodStrings.category,
  tolerance: foodStrings.tolerance.label,
  mealType: mealStrings.mealType,
  preparation: mealStrings.preparation,
  unit: mealStrings.units.short,
  symptom: reactionStrings.symptom,
  symptomGroup: reactionStrings.group,
  painLocation: reactionStrings.painLocation,
  alertKind: alertStrings.kind,
  sleepQuality: dailyHealthStrings.sleepQuality,
  ostomyConsistency: ostomyStrings.consistency,
  careTeamRole: profileStrings.careTeam.roles,
};

export function createLabelResolver(): LabelResolver {
  return {
    label(vocabulary, code) {
      const labels = VOCABULARIES[vocabulary];
      const key = String(code);
      return Object.hasOwn(labels, key) ? labels[key] : undefined;
    },
  };
}
