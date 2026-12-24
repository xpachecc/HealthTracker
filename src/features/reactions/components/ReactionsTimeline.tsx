// Today's symptom entries, newest first, with delete + Undo "Symptom deleted." (spec 005 AC36, AC38). Renders nothing
// when there are none (the meals timeline owns the empty line).
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useServices } from '../../../app/providers';
import { Snackbar } from '../../../ui/Snackbar';
import { useToday } from '../../_shared';
import { reactionStrings as s } from '../strings';
import { ReactionTimelineRow } from './ReactionTimelineRow';
import { loadReactionDay } from './reaction-day';

export function ReactionsTimeline() {
  const { repos, services } = useServices();
  const today = useToday();
  const [deleted, setDeleted] = useState<string | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const entries = useLiveQuery(() => loadReactionDay(repos, today), [repos, today]);
  if (entries === undefined) return null;

  const remove = (reactionId: string) => {
    setFailed(false);
    services.reactions.delete(reactionId).then(
      () => setDeleted(reactionId),
      () => setFailed(true),
    );
  };
  return (
    <section aria-label={s.entry.timeline} hidden={entries.length === 0 && deleted === undefined && !failed}>
      <ul>
        {entries.map((entry) => (
          <ReactionTimelineRow key={entry.members[0]?.id} {...entry} onDelete={remove} />
        ))}
      </ul>
      {failed && <p role="alert" className="px-4 py-3">{s.entry.undoFailed}</p>}
      {deleted !== undefined && (
        <Snackbar
          message={s.entry.deleted}
          actionLabel={s.entry.undo}
          onAction={() => {
            const id = deleted;
            setDeleted(undefined);
            services.reactions.restore(id).catch(() => setFailed(true));
          }}
          onDismiss={() => setDeleted(undefined)}
        />
      )}
    </section>
  );
}
