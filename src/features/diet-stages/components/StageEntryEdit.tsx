import { useId, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import { ScreenHeading } from '../../../app/shell/ScreenHeading';
import { DietStageError } from '../../../application/services/diet-stage-service';
import { localDateOf } from '../../../domain/dates/local-date';
import type { PlanError } from '../../../domain/diet/history-ops';
import { TEXT_LIMITS } from '../../../domain/schemas/common';
import type { DietStageEntry } from '../../../domain/schemas/diet-stage-entry';
import { SaveErrorBanner } from '../../../ui/SaveErrorBanner';
import { StickySaveBar } from '../../../ui/StickySaveBar';
import { useToday } from '../../_shared';
import { LocalDateField } from '../../profile';
import { useStageHistory } from '../hooks/useStageHistory';
import { dietStageStrings as s } from '../strings';
import { monthDayOf } from './format';
import { offerStageUndo, type StageLocationState } from './stage-undo';
import { stageShortLabel } from './stage-labels';
import { buttonClass, fieldClass, fieldGroupClass, labelClass, metaClass } from '../../../ui/classes';

/** AC20 copy for an `out_of_bounds` refusal (variants without a predecessor drop that clause). */
function boundsMessage(error: Extract<PlanError, { code: 'out_of_bounds' }>, tz: string): string {
  const end = error.endedAt === undefined ? undefined : monthDayOf(error.endedAt, tz);
  if (error.predecessor === undefined) return end === undefined ? s.edit.boundsFirstOpen : s.edit.boundsFirst(end);
  const prevStage = s.stage.short[error.predecessor.stageCode];
  const prevDate = monthDayOf(error.predecessor.startedAt, tz);
  return end === undefined ? s.edit.boundsOpen(prevStage, prevDate) : s.edit.bounds(prevStage, prevDate, end);
}

function EditForm({ entry, isSole }: { entry: DietStageEntry; isSole: boolean }) {
  const { services, clock } = useServices();
  const navigate = useNavigate();
  const today = useToday();
  const noteId = useId();
  const [date, setDate] = useState(() => localDateOf(entry.startedAt, clock.tz()));
  const [note, setNote] = useState(entry.notes ?? '');
  const [error, setError] = useState<string | undefined>(undefined);
  const [failures, setFailures] = useState(0);

  const back = (state?: StageLocationState) => navigate('/progress/stage', { replace: true, state });

  const save = async () => {
    try {
      await services.dietStages.editEntry(entry.id, {
        date: date || undefined,
        notes: note.trim() === '' ? null : note,
      });
      back();
    } catch (caught) {
      if (caught instanceof DietStageError && caught.error.code === 'out_of_bounds')
        setError(boundsMessage(caught.error, clock.tz()));
      else setFailures((n) => n + 1);
    }
  };

  const remove = async () => {
    try {
      const { undo } = await services.dietStages.deleteEntry(entry.id);
      back({ stageUndo: offerStageUndo(s.edit.deleted, undo) });
    } catch {
      setFailures((n) => n + 1);
    }
  };

  return (
    <div className="flex flex-col gap-4 [&>.c-save-bar]:-mx-(--gutter)">
      <ScreenHeading name={s.edit.title} lead={{ to: '/progress/stage' }} />
      <SaveErrorBanner failures={failures} />
      <div className={fieldGroupClass}>
        <p className={labelClass}>{s.edit.stage}</p>
        <p>{stageShortLabel(entry.stageCode)}</p>
      </div>
      <LocalDateField
        label={s.edit.startDate}
        value={date}
        max={today}
        error={error}
        onChange={(value) => {
          setDate(value);
          setError(undefined);
        }}
      />
      <div className={fieldGroupClass}>
        <label htmlFor={noteId} className={labelClass}>
          {s.edit.note}
        </label>
        <textarea
          id={noteId}
          className={`${fieldClass} min-h-24`}
          maxLength={TEXT_LIMITS.notes}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
      {isSole ? (
        <p className={metaClass}>{s.edit.soleEntry}</p>
      ) : (
        <button type="button" className={`${buttonClass('danger-text')} c-flush`} onClick={() => void remove()}>
          {s.edit.delete}
        </button>
      )}
      <StickySaveBar label={s.edit.save} onSave={() => void save()} />
    </div>
  );
}

/** `/progress/stage/entry/:entryId` — Edit stage period (spec 003 AC18–AC22). */
export function StageEntryEdit() {
  const { entryId } = useParams();
  const history = useStageHistory();
  if (history === undefined) return null;
  const entry = history.find((candidate) => candidate.id === entryId);
  if (entry === undefined) return <Navigate to="/progress/stage" replace />;
  return <EditForm key={entry.id} entry={entry} isSole={history.length === 1} />;
}
