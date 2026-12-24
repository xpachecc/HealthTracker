// "When did it start?" (spec 005 AC18): "About 1 h 15 min after Lunch" from the most recent selected meal, or typed
// minutes (0–10,080) after [Change]. The caller hides it for "Not food-related" and when no meal is selected.
import { useState } from 'react';
import { formatMinutes } from '../../../domain/reactions/onset';
import { REACTION_LIMITS } from '../../../domain/schemas/reaction';
import { reactionStrings as s } from '../strings';
import { fieldClass, fieldGroupClass, flushTextButtonClass, labelClass } from '../../../ui/classes';

export interface OnsetFieldProps {
  minutes: number | undefined;
  mealLabel: string;
  onChange(minutes: number | undefined): void;
}

export function OnsetField({ minutes, mealLabel, onChange }: OnsetFieldProps) {
  const [editing, setEditing] = useState(false);
  // The typed text while editing (an empty field falls back to the computed onset without fighting the input).
  const [text, setText] = useState('');
  return (
    <div className={fieldGroupClass}>
      <p className={labelClass}>{s.details.onsetLabel}</p>
      {minutes !== undefined && <p>{s.details.onsetAfter(formatMinutes(minutes), mealLabel)}</p>}
      {editing ? (
        <label className={fieldGroupClass}>
          <span className={labelClass}>{s.details.onsetMinutesLabel}</span>
          <input
            className={fieldClass}
            type="number"
            inputMode="numeric"
            min={0}
            max={REACTION_LIMITS.minutesMax}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              const value = Number.parseInt(event.target.value, 10);
              onChange(Number.isNaN(value) ? undefined : Math.min(REACTION_LIMITS.minutesMax, Math.max(0, value)));
            }}
          />
        </label>
      ) : (
        <button
          type="button"
          className={flushTextButtonClass}
          onClick={() => {
            setText(minutes === undefined ? '' : String(minutes));
            setEditing(true);
          }}
        >
          {s.details.onsetChange}
        </button>
      )}
    </div>
  );
}
