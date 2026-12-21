// One symptom entry on the Today timeline (spec 005 AC34, AC36, AC38; UX §3.5 EntryCard): "Bloating · 4/10 · after
// Lunch", the time, and a ⋯ menu with Edit · Delete. The card opens the entry in the form.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import type { CustomSymptom } from '../../../domain/schemas/custom-symptom';
import type { Meal } from '../../../domain/schemas/meal';
import type { Reaction } from '../../../domain/schemas/reaction';
import { Sheet } from '../../../ui/Sheet';
import { reactionStrings as s } from '../strings';
import { entryRowText, orderedMembers, storedSymptomLabel } from './reaction-entry';

export interface ReactionTimelineRowProps {
  members: readonly Reaction[];
  liveMeals: ReadonlyMap<string, Meal>;
  customs: readonly CustomSymptom[];
  onDelete(reactionId: string): void;
}

export function ReactionTimelineRow({ members, liveMeals, customs, onDelete }: ReactionTimelineRowProps) {
  const { env } = useServices();
  const navigate = useNavigate();
  const [menu, setMenu] = useState(false);
  const first = orderedMembers(members)[0];
  if (first === undefined) return null;
  const symptoms = orderedMembers(members)
    .map((member) => storedSymptomLabel(member.symptomCode, customs))
    .join(', ');
  const time = new Intl.DateTimeFormat(env.locale, { timeZone: first.tz, hour: 'numeric', minute: '2-digit' }).format(
    new Date(first.observedAt),
  );
  return (
    <li className="meal-entry">
      <Link to={`/log/reaction/${first.id}`} className="meal-entry__card">
        <span className="meal-entry__title">{entryRowText(members, liveMeals, customs)}</span>
        <span className="t-meta">{time}</span>
      </Link>
      <button
        type="button"
        className="ui-chip meal-entry__menu"
        aria-label={s.entry.actions(symptoms)}
        onClick={() => setMenu(true)}
      >
        <span aria-hidden="true">⋯</span>
      </button>
      <Sheet open={menu} title={s.entry.actionsTitle} closeLabel={s.entry.close} onClose={() => setMenu(false)}>
        <div className="meal-chip-menu">
          <button
            type="button"
            className="ui-button ui-button--secondary"
            onClick={() => navigate(`/log/reaction/${first.id}`)}
          >
            {s.entry.edit}
          </button>
          <button
            type="button"
            className="ui-button ui-button--text"
            onClick={() => {
              setMenu(false);
              onDelete(first.id);
            }}
          >
            {s.entry.delete}
          </button>
        </div>
      </Sheet>
    </li>
  );
}
