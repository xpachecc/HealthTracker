// One allergy / intolerance / preference list (spec 002 AC12–AC13); used by /setup/constraints and /more/profile.
import { useId, useState, type FormEvent } from 'react';
import { addConstraint } from '../../../domain/profile/constraints';
import { CONSTRAINT_SUGGESTIONS, isConstraintSuggestionCode } from '../../../domain/reference/constraint-suggestions';
import { PROFILE_LIMITS } from '../../../domain/schemas/patient-profile';
import { profileStrings } from '../strings';
import { Icon } from '../../../ui/Icon';
import { buttonClass, chipClass, chipRowClass, fieldClass, fieldGroupClass, headingClass, labelClass, metaClass } from '../../../ui/classes';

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
    <section className={fieldGroupClass} aria-labelledby={headingId}>
      <h2 id={headingId} className={headingClass}>
        {label}
      </h2>
      <ul className={chipRowClass}>
        {list.map((entry, index) => (
          <li key={entry}>
            <span className="inline-flex min-h-target items-center rounded-control border border-input bg-card ps-4">
              {constraintLabel(entry)}
              <button type="button" className="inline-flex size-target flex-none cursor-pointer items-center justify-center rounded-control text-muted-foreground" aria-label={s.remove(constraintLabel(entry))} onClick={() => remove(index)}>
                <Icon name="close" size={20} />
              </button>
            </span>
          </li>
        ))}
        {!open && (
          <li>
            <button type="button" className={chipClass()} aria-label={`${s.add} — ${label}`} onClick={() => setOpen(true)}>
              {s.add}
            </button>
          </li>
        )}
      </ul>
      {open && (
        <form className={fieldGroupClass} onSubmit={submitText}>
          <label className={labelClass} htmlFor={`${headingId}-text`}>
            {s.entryField(label)}
          </label>
          <div className="flex gap-2">
            <input
              id={`${headingId}-text`}
              className={fieldClass}
              value={text}
              maxLength={PROFILE_LIMITS.constraintEntry}
              onChange={(event) => setText(event.target.value)}
            />
            <button type="submit" className={buttonClass('secondary')}>
              {s.addEntry}
            </button>
          </div>
          <div className={chipRowClass} role="group" aria-label={s.suggestions(label)}>
            {CONSTRAINT_SUGGESTIONS.map((suggestion) => (
              <button key={suggestion.code} type="button" className={chipClass()} onClick={() => add(suggestion.code)}>
                {s.labels[suggestion.code]}
              </button>
            ))}
          </div>
        </form>
      )}
      {atMax && (
        <p className={metaClass} role="status">
          {s.max}
        </p>
      )}
    </section>
  );
}
