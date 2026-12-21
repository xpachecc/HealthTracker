// One allergy / intolerance / preference list (spec 002 AC12–AC13); used by /setup/constraints and /more/profile.
import { useId, useState, type FormEvent } from 'react';
import { addConstraint } from '../../../domain/profile/constraints';
import { CONSTRAINT_SUGGESTIONS, isConstraintSuggestionCode } from '../../../domain/reference/constraint-suggestions';
import { PROFILE_LIMITS } from '../../../domain/schemas/patient-profile';
import { profileStrings } from '../strings';

const s = profileStrings.constraints;

/** Display label for a stored entry: a suggestion code's label, or the user's own text. */
export function constraintLabel(entry: string): string {
  return isConstraintSuggestionCode(entry) ? s.labels[entry] : entry;
}

export interface ConstraintListEditorProps {
  label: string;
  list: string[];
  onChange(list: string[]): void;
}

export function ConstraintListEditor({ label, list, onChange }: ConstraintListEditorProps) {
  const headingId = useId();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [atMax, setAtMax] = useState(false);

  const add = (value: string) => {
    const result = addConstraint(list, value);
    setAtMax(!result.ok && result.error === 'max');
    if (result.ok) onChange(result.list);
    // Duplicates and blank text are silently not added (AC13).
    return result.ok || result.error === 'duplicate';
  };

  const submitText = (event: FormEvent) => {
    event.preventDefault();
    if (add(text)) setText('');
  };

  const remove = (index: number) => {
    setAtMax(false);
    onChange(list.filter((_, i) => i !== index));
  };

  return (
    <section className="profile-constraints" aria-labelledby={headingId}>
      <h2 id={headingId} className="t-heading">
        {label}
      </h2>
      <ul className="profile-chips">
        {list.map((entry, index) => (
          <li key={entry}>
            <span className="ui-chip profile-chip">
              {constraintLabel(entry)}
              <button type="button" className="profile-chip__remove" aria-label={s.remove(constraintLabel(entry))} onClick={() => remove(index)}>
                ✕
              </button>
            </span>
          </li>
        ))}
        {!open && (
          <li>
            <button type="button" className="ui-chip" aria-label={`${s.add} — ${label}`} onClick={() => setOpen(true)}>
              {s.add}
            </button>
          </li>
        )}
      </ul>
      {open && (
        <form className="profile-constraint-add" onSubmit={submitText}>
          <label className="t-label" htmlFor={`${headingId}-text`}>
            {s.entryField(label)}
          </label>
          <div className="profile-constraint-add__row">
            <input
              id={`${headingId}-text`}
              className="profile-input"
              value={text}
              maxLength={PROFILE_LIMITS.constraintEntry}
              onChange={(event) => setText(event.target.value)}
            />
            <button type="submit" className="ui-button ui-button--secondary">
              {s.addEntry}
            </button>
          </div>
          <div className="profile-chips" role="group" aria-label={s.suggestions(label)}>
            {CONSTRAINT_SUGGESTIONS.map((suggestion) => (
              <button key={suggestion.code} type="button" className="ui-chip" onClick={() => add(suggestion.code)}>
                {s.labels[suggestion.code]}
              </button>
            ))}
          </div>
        </form>
      )}
      {atMax && (
        <p className="t-meta" role="status">
          {s.max}
        </p>
      )}
    </section>
  );
}
