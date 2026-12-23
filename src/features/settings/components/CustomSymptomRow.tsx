// A custom symptom on `/more/symptoms` (spec 005 AC16): rename (code unchanged), hide/show, delete when unused (with a
// confirm; a used symptom stays and the user is offered Hide).
import { useState } from 'react';
import { useServices } from '../../../app/providers';
import { DuplicateSymptomNameError } from '../../../application/reactions/custom-symptom-service';
import type { CustomSymptom } from '../../../domain/schemas/custom-symptom';
import { Sheet } from '../../../ui/Sheet';
import { settingsStrings } from '../strings';
import { SymptomVisibilityRow } from './SymptomVisibilityRow';
import { buttonClass, fieldClass, fieldGroupClass, labelClass } from '../../../ui/classes';

export interface CustomSymptomRowProps {
  symptom: CustomSymptom;
  hidden: boolean;
  onMessage(message: string | undefined): void;
}

export function CustomSymptomRow({ symptom, hidden, onMessage }: CustomSymptomRowProps) {
  const { services } = useServices();
  const copy = settingsStrings.symptoms;
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(symptom.name);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const rename = async () => {
    try {
      await services.customSymptoms.rename(symptom.id, name);
      setRenaming(false);
      onMessage(undefined);
    } catch (error) {
      onMessage(error instanceof DuplicateSymptomNameError ? copy.nameTaken : undefined);
    }
  };
  const remove = async () => {
    setConfirmDelete(false);
    const outcome = await services.customSymptoms.deleteIfUnused(symptom.id);
    onMessage(outcome === 'in_use' ? copy.inUse : undefined);
  };

  return (
    <>
      <SymptomVisibilityRow code={`custom:${symptom.id}`} name={symptom.name} hidden={hidden} />
      <li className="flex min-h-target flex-wrap items-center gap-2 border-b border-border px-1 pb-2">
        {renaming ? (
          <>
            <label className={fieldGroupClass}>
              <span className={labelClass}>{copy.renameLabel}</span>
              <input
                className={fieldClass}
                value={name}
                maxLength={60}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <button
              type="button"
              className={buttonClass('secondary')}
              disabled={name.trim() === ''}
              onClick={() => void rename()}
            >
              {copy.save}
            </button>
            <button type="button" className={buttonClass('text')} onClick={() => setRenaming(false)}>
              {copy.cancel}
            </button>
          </>
        ) : (
          <button type="button" className={buttonClass('text')} onClick={() => setRenaming(true)}>
            {copy.rename(symptom.name)}
          </button>
        )}
        <button type="button" className={buttonClass('text')} onClick={() => setConfirmDelete(true)}>
          {copy.delete(symptom.name)}
        </button>
      </li>
      <Sheet
        open={confirmDelete}
        title={copy.deleteTitle}
        closeLabel={copy.keep}
        onClose={() => setConfirmDelete(false)}
      >
        <button type="button" className={buttonClass('text')} onClick={() => void remove()}>
          {copy.deleteConfirm}
        </button>
      </Sheet>
    </>
  );
}
