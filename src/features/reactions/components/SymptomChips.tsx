// "What are you feeling?" chips (spec 005 AC11, AC12): four built-in groups then "Yours", multi-select toggle chips
// (selection shown by ✓ + pressed state, never colour alone), hidden symptoms left out, "+ Add symptom".
import { useId } from 'react';
import type { ReactionFormSymptom } from '../hooks/useReactionDraft';
import { reactionStrings as s } from '../strings';
import type { SymptomChipOption } from './symptom-options';
import { symptomKey } from './reaction-form-state';
import { chipClass, fieldGroupClass, metaClass, wideOptionGridClass } from '../../../ui/classes';

export interface SymptomChipsProps {
  groups: { heading: string; options: SymptomChipOption[] }[];
  selected: readonly ReactionFormSymptom[];
  onToggle(symptom: ReactionFormSymptom): void;
  onAdd(): void;
}

export function SymptomChips({ groups, selected, onToggle, onAdd }: SymptomChipsProps) {
  const keys = new Set(selected.map(symptomKey));
  return (
    <div className="flex flex-col gap-4">
      {groups.map((group, index) => (
        <div key={group.heading} role="group" aria-label={group.heading} data-slot="symptom-group" className={fieldGroupClass}>
          <p className={metaClass}>{group.heading}</p>
          <div className={wideOptionGridClass}>
            {group.options.map((option) => (
              <SymptomChip
                key={option.key}
                option={option}
                pressed={keys.has(symptomKey(option.symptom))}
                onToggle={onToggle}
              />
            ))}
            {index === groups.length - 1 && (
              <button type="button" className={chipClass()} onClick={onAdd}>
                {s.details.addSymptom}
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function SymptomChip({
  option,
  pressed,
  onToggle,
}: {
  option: SymptomChipOption;
  pressed: boolean;
  onToggle(symptom: ReactionFormSymptom): void;
}) {
  const descriptionId = useId();
  return (
    <button
      type="button"
      className={chipClass(pressed)}
      aria-pressed={pressed}
      aria-describedby={option.description === undefined ? undefined : descriptionId}
      onClick={() => onToggle(option.symptom)}
    >
      {pressed && <span aria-hidden="true">✓ </span>}
      {option.label}
      {option.description !== undefined && (
        <span id={descriptionId} className="sr-only">
          {option.description}
        </span>
      )}
    </button>
  );
}
