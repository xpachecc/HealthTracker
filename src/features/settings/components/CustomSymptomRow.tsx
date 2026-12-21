// A custom symptom on `/more/symptoms` (spec 005 AC16): rename (code unchanged), hide/show, delete when unused (with a
// confirm; a used symptom stays and the user is offered Hide).
import { useState } from 'react';
import { useServices } from '../../../app/providers';
import { DuplicateSymptomNameError } from '../../../application/reactions/custom-symptom-service';
import type { CustomSymptom } from '../../../domain/schemas/custom-symptom';
import { Sheet } from '../../../ui/Sheet';
import { settingsStrings } from '../strings';
import { SymptomVisibilityRow } from './SymptomVisibilityRow';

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
      <li className="settings-symptoms__actions">
        {renaming ? (
          <>
            <label className="meal-form__notes">
              <span className="t-label">{copy.renameLabel}</span>
              <input
                className="profile-input"
                value={name}
                maxLength={60}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <button
              type="button"
              className="ui-button ui-button--secondary"
              disabled={name.trim() === ''}
              onClick={() => void rename()}
            >
              {copy.save}
            </button>
            <button type="button" className="ui-button ui-button--text" onClick={() => setRenaming(false)}>
              {copy.cancel}
            </button>
          </>
        ) : (
          <button type="button" className="ui-button ui-button--text" onClick={() => setRenaming(true)}>
            {copy.rename(symptom.name)}
          </button>
        )}
        <button type="button" className="ui-button ui-button--text" onClick={() => setConfirmDelete(true)}>
          {copy.delete(symptom.name)}
        </button>
      </li>
      <Sheet
        open={confirmDelete}
        title={copy.deleteTitle}
        closeLabel={copy.keep}
        onClose={() => setConfirmDelete(false)}
      >
        <button type="button" className="ui-button ui-button--text" onClick={() => void remove()}>
          {copy.deleteConfirm}
        </button>
      </Sheet>
    </>
  );
}
