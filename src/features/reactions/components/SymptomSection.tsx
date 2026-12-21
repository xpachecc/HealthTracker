// Symptom, severity and detail sections of the reaction form (spec 005 AC11–AC21; UX §6.5): chips, "+ Add symptom",
// "How strong?", "Where?" and "How many times?" (revealed automatically), "When did it start?", More details → "How
// long?".
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useEnabledModules, useServices } from '../../../app/providers';
import { isVomiting, revealsLocation, type SymptomGroup } from '../../../domain/reference/symptoms';
import type { Meal } from '../../../domain/schemas/meal';
import { Disclosure } from '../../../ui/Disclosure';
import { mealStrings } from '../../meals';
import type { ReactionFormState, ReactionFormSymptom } from '../hooks/useReactionDraft';
import { reactionStrings as s } from '../strings';
import { AddSymptomSheet } from './AddSymptomSheet';
import { DurationChips } from './DurationChips';
import { OnsetField } from './OnsetField';
import { PainLocationChips } from './PainLocationChips';
import { SeverityPickers } from './SeverityPickers';
import { SymptomChips } from './SymptomChips';
import { VomitCountStepper } from './VomitCountStepper';
import { onsetOf, symptomKey } from './reaction-form-state';
import { resolveTypedSymptom, symptomChipGroups, symptomLabel } from './symptom-options';

export interface SymptomSectionProps {
  form: ReactionFormState;
  change(next: ReactionFormState): void;
  /** Selected live meals (for the onset line). */
  selectedMeals: readonly Meal[];
}

export function SymptomSection({ form, change, selectedMeals }: SymptomSectionProps) {
  const { repos } = useServices();
  const ostomyEnabled = useEnabledModules().some((module) => module.id === 'ostomy');
  const customs = useLiveQuery(() => repos.customSymptoms.all(), [repos.customSymptoms]) ?? [];
  const hidden = useLiveQuery(async () => (await repos.settings.get()).hiddenSymptomCodes, [repos.settings]) ?? [];
  const [adding, setAdding] = useState(false);

  const toggle = (symptom: ReactionFormSymptom) => {
    const key = symptomKey(symptom);
    const selected = form.symptoms.some((other) => symptomKey(other) === key);
    change({
      ...form,
      symptoms: selected ? form.symptoms.filter((other) => symptomKey(other) !== key) : [...form.symptoms, symptom],
    });
  };
  const add = (name: string, group: SymptomGroup) => {
    setAdding(false);
    const symptom = resolveTypedSymptom(name, group, customs);
    if (!form.symptoms.some((other) => symptomKey(other) === symptomKey(symptom))) {
      change({ ...form, symptoms: [...form.symptoms, symptom] });
    }
  };

  const codes = form.symptoms.flatMap((symptom) => (symptom.code === undefined ? [] : [symptom.code]));
  const latest = [...selectedMeals].sort((a, b) => b.eatenAt.localeCompare(a.eatenAt))[0];
  return (
    <>
      <SymptomChips
        groups={symptomChipGroups(customs, hidden, form.symptoms)}
        selected={form.symptoms}
        onToggle={toggle}
        onAdd={() => setAdding(true)}
      />
      <AddSymptomSheet open={adding} onAdd={add} onClose={() => setAdding(false)} />
      <SeverityPickers
        form={form}
        labels={form.symptoms.map((symptom) => symptomLabel(symptom, customs))}
        change={change}
      />
      {codes.some(revealsLocation) && (
        <PainLocationChips
          value={form.painLocation}
          ostomyEnabled={ostomyEnabled}
          onChange={(painLocation) => change({ ...form, painLocation })}
        />
      )}
      {codes.some(isVomiting) && (
        <VomitCountStepper value={form.vomitCount} onChange={(vomitCount) => change({ ...form, vomitCount })} />
      )}
      {!form.notFoodRelated && latest !== undefined && (
        <OnsetField
          minutes={onsetOf(form, selectedMeals)}
          mealLabel={mealStrings.mealType[latest.mealType]}
          onChange={(onsetMinutes) => change({ ...form, onsetMinutes })}
        />
      )}
      <Disclosure summary={s.details.moreDetails}>
        <DurationChips value={form.duration} onChange={(duration) => change({ ...form, duration })} />
      </Disclosure>
    </>
  );
}
