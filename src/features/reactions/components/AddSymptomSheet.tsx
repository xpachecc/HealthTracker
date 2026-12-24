// "+ Add symptom" (spec 005 AC14, AC15): name + group. Nothing is written here — a new symptom is created on Save in
// the same transaction; a name matching an existing symptom selects that one.
import { useState } from 'react';
import { SYMPTOM_GROUP_CODES, type SymptomGroup } from '../../../domain/reference/symptoms';
import { Sheet } from '../../../ui/Sheet';
import { reactionStrings as s } from '../strings';
import { buttonClass, checkRowClass, fieldClass, fieldGroupClass, labelClass } from '../../../ui/classes';

export interface AddSymptomSheetProps {
  open: boolean;
  onAdd(name: string, group: SymptomGroup): void;
  onClose(): void;
}

export function AddSymptomSheet({ open, onAdd, onClose }: AddSymptomSheetProps) {
  const [name, setName] = useState('');
  const [group, setGroup] = useState<SymptomGroup>('lower_gi');
  const valid = name.trim().length > 0 && name.trim().length <= 60;
  return (
    <Sheet open={open} title={s.details.addSymptomTitle} closeLabel={s.details.close} onClose={onClose}>
      <label className={fieldGroupClass}>
        <span className={labelClass}>{s.details.nameLabel}</span>
        <input
          className={fieldClass}
          value={name}
          maxLength={60}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <fieldset className={fieldGroupClass}>
        <legend className={labelClass}>{s.details.groupLabel}</legend>
        {SYMPTOM_GROUP_CODES.map((code) => (
          <label key={code} className={checkRowClass}>
            <input type="radio" name="symptom-group" checked={group === code} onChange={() => setGroup(code)} />
            {s.group[code]}
          </label>
        ))}
      </fieldset>
      <button
        type="button"
        className={buttonClass('primary')}
        disabled={!valid}
        onClick={() => {
          onAdd(name, group);
          setName('');
        }}
      >
        {s.details.add}
      </button>
    </Sheet>
  );
}
