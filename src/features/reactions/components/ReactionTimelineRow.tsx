// One symptom entry on the Today timeline (spec 005 AC34, AC36, AC38; UX §3.5 EntryCard): "Bloating · 4/10 · after
// Lunch", the time, and a ⋯ menu with Edit · Delete. The card opens the entry in the form.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import type { JournalEntryRowProps } from '../../../application/modules/types';
import type { CustomSymptom } from '../../../domain/schemas/custom-symptom';
import type { Meal } from '../../../domain/schemas/meal';
import type { Reaction } from '../../../domain/schemas/reaction';
import { Sheet } from '../../../ui/Sheet';
import { useEntryDay } from '../../_shared';
import { reactionStrings as s } from '../strings';
import type { ReactionDay } from './reaction-day';
import { entryRowText, orderedMembers, storedSymptomLabel } from './reaction-entry';
import { buttonClass, entryLinkClass, iconButtonClass, metaClass, rowClass, tileClass } from '../../../ui/classes';
import { Icon } from '../../../ui/Icon';

export interface ReactionTimelineRowProps {
  members: readonly Reaction[];
  liveMeals: ReadonlyMap<string, Meal>;
  customs: readonly CustomSymptom[];
  onDelete(reactionId: string): void;
}

export function ReactionTimelineRow({ members, liveMeals, customs, onDelete }: ReactionTimelineRowProps) {
  const { env } = useServices();
  const navigate = useNavigate();
  const day = useEntryDay();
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
    <li className={rowClass}>
      <span className={tileClass}>
        <Icon name="symptom" size={20} />
      </span>
      <Link to={`/log/reaction/${first.id}`} state={{ day }} className={entryLinkClass}>
        <span data-slot="entry-title" className="font-semibold">{entryRowText(members, liveMeals, customs)}</span>
        <span className={metaClass}>{time}</span>
      </Link>
      <button
        type="button"
        className={`${iconButtonClass} relative z-1`}
        aria-label={s.entry.actions(symptoms)}
        onClick={() => setMenu(true)}
      >
        <Icon name="more" />
      </button>
      <Sheet open={menu} title={s.entry.actionsTitle} closeLabel={s.entry.close} onClose={() => setMenu(false)}>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            className={buttonClass('secondary')}
            onClick={() => navigate(`/log/reaction/${first.id}`, { state: { day } })}
          >
            {s.entry.edit}
          </button>
          <button
            type="button"
            className={buttonClass('text')}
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

/** The same row on a Journal day (spec 016 FR-6). */
export function JournalReactionRow({ entry, onDelete }: JournalEntryRowProps) {
  return <ReactionTimelineRow {...(entry.data as ReactionDay)} onDelete={onDelete} />;
}
