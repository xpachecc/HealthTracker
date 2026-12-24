// Inline notes under one item (spec 004 AC16, AC19, AC20, AC22, AC23; UX F4): the stage and constraint notes of the
// item in one info card with the inline suffix; an unknown typical stage shows only a `meta` line with a link to
// edit the food. Save is never blocked.
import { Link } from 'react-router-dom';
import type { ItemNote } from '../../../application/meals/build-notes';
import { INLINE_SUFFIX } from '../../../domain/alerts/messages';
import { AlertCard } from '../../../ui/AlertCard';
import { mealStrings as s } from '../strings';
import { metaClass } from '../../../ui/classes';

export function ItemNotes({ note, foodId }: { note: ItemNote | undefined; foodId: string | undefined }) {
  if (note === undefined) return null;
  return (
    <>
      {note.notes.length > 0 && (
        <AlertCard variant="info" label={s.notes.label}>
          <p>{`${note.notes.map((n) => n.message).join(' ')}${INLINE_SUFFIX}`}</p>
        </AlertCard>
      )}
      {note.stageOutcome === 'unknown' && (
        <p className={metaClass}>
          {s.notes.noTypicalStage}{' '}
          {foodId !== undefined && <Link to={`/progress/foods/${foodId}/edit`}>{s.notes.editFood}</Link>}
        </p>
      )}
    </>
  );
}
