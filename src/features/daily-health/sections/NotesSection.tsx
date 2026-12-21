// Notes section (spec 006 AC21): free text up to 2,000 characters, autosaved like every other field.
import { useState } from 'react';
import { TEXT_LIMITS } from '../../../domain/schemas/common';
import type { CheckInSection, CheckInSectionProps } from '../components/check-in-section';
import { dailyHealthStrings as s } from '../strings';

const SUMMARY_CHARS = 40;

export function NotesSection({ values, set }: CheckInSectionProps) {
  // The text is kept locally while typing: the stored value is trimmed, which would otherwise eat a trailing space.
  const [text, setText] = useState(values.notes ?? '');
  return (
    <label className="meal-form__notes">
      <span className="t-label">{s.notes.label}</span>
      <textarea
        className="profile-input"
        maxLength={TEXT_LIMITS.notes}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          set({ notes: event.target.value === '' ? undefined : event.target.value });
        }}
      />
    </label>
  );
}

export const notesSection: CheckInSection = {
  heading: s.notes.heading,
  Component: NotesSection,
  summary: (values) => {
    const text = values.notes?.trim();
    if (text === undefined || text === '') return undefined;
    return text.length > SUMMARY_CHARS ? `${text.slice(0, SUMMARY_CHARS).trimEnd()}…` : text;
  },
};
