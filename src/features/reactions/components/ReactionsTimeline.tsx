// Today's symptom entries, newest first, with delete + Undo "Symptom deleted." (spec 005 AC36, AC38). Renders nothing
// when there are none (the meals timeline owns the empty line).
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useServices } from '../../../app/providers';
import type { Meal } from '../../../domain/schemas/meal';
import { Snackbar } from '../../../ui/Snackbar';
import { useToday } from '../../_shared';
import { reactionStrings as s } from '../strings';
import { ReactionTimelineRow } from './ReactionTimelineRow';
import { groupEntries } from './reaction-entry';
import { listClass } from '../../../ui/classes';

export function ReactionsTimeline() {
  const { repos, services } = useServices();
  const today = useToday();
  const [deleted, setDeleted] = useState<string | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const data = useLiveQuery(async () => {
    const reactions = await repos.reactions.listByLocalDate(today);
    const mealIds = [...new Set(reactions.flatMap((reaction) => reaction.mealIds))];
    const meals = await repos.meals.getMany(mealIds);
    return {
      entries: groupEntries(reactions),
      liveMeals: new Map<string, Meal>(meals.map((meal) => [meal.id, meal])),
      customs: await repos.customSymptoms.all({ includeDeleted: true }),
    };
  }, [repos, today]);
  if (data === undefined) return null;

  const remove = (reactionId: string) => {
    setFailed(false);
    services.reactions.delete(reactionId).then(
      () => setDeleted(reactionId),
      () => setFailed(true),
    );
  };
  return (
    <section aria-label={s.entry.timeline} hidden={data.entries.length === 0 && deleted === undefined && !failed}>
      <ul className={listClass}>
        {data.entries.map((members) => (
          <ReactionTimelineRow
            key={members[0]?.id}
            members={members}
            liveMeals={data.liveMeals}
            customs={data.customs}
            onDelete={remove}
          />
        ))}
      </ul>
      {failed && <p role="alert">{s.entry.undoFailed}</p>}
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
