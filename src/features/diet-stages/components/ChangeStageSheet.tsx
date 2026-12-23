import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import type { StageCode } from '../../../domain/reference/diet-stages';
import { TEXT_LIMITS } from '../../../domain/schemas/common';
import { SaveErrorBanner } from '../../../ui/SaveErrorBanner';
import { Sheet } from '../../../ui/Sheet';
import { useDraft, useToday } from '../../_shared';
import { formatMonthDay, LocalDateField } from '../../profile';
import { DietStageError, type StageChangeResult } from '../../../application/services/diet-stage-service';
import { dietStageStrings as s } from '../strings';
import { monthDayOf } from './format';
import { stageShortLabel } from './stage-labels';
import { buttonClass, fieldClass, fieldGroupClass, labelClass, metaClass } from '../../../ui/classes';

export const STAGE_CHANGE_NOTE_DRAFT = 'stage-change-note';

export interface ChangeStageSheetProps {
  code: StageCode;
  onClose(): void;
  /** Called after a successful save with the snackbar message and the change result. */
  onSaved(message: string, result: StageChangeResult): void;
}

/** Confirm sheet (AC8–AC14): "Move to ④ Pureed?", Starting (max today), optional Note; identical copy for every direction. */
export function ChangeStageSheet({ code, onClose, onSaved }: ChangeStageSheetProps) {
  const { services } = useServices();
  const today = useToday();
  const draft = useDraft<{ note: string }>(STAGE_CHANGE_NOTE_DRAFT);
  const noteId = useId();
  const [date, setDate] = useState(today);
  const [note, setNote] = useState<string | undefined>(undefined);
  const [before, setBefore] = useState<{ entryId: string; date: string } | undefined>(undefined);
  const [failures, setFailures] = useState(0);
  const noteValue = note ?? draft.draft?.note ?? '';

  const save = async () => {
    const starting = date || today;
    try {
      const result = await services.dietStages.changeStage(
        code,
        starting,
        noteValue.trim() === '' ? undefined : noteValue,
      );
      await draft.discard();
      const name = s.stage.short[code];
      onSaved(
        starting === today ? s.change.setFromToday(name) : s.change.setFromDate(name, formatMonthDay(starting)),
        result,
      );
    } catch (error) {
      if (error instanceof DietStageError && error.error.code === 'before_current') {
        setBefore({ entryId: error.error.openEntryId, date: error.error.openStartedAt });
      } else {
        setFailures((n) => n + 1);
      }
    }
  };

  return (
    <Sheet
      open
      title={s.change.confirmTitle(stageShortLabel(code))}
      closeLabel={s.change.cancelSheet}
      onClose={onClose}
    >
      <SaveErrorBanner failures={failures} />
      <LocalDateField
        label={s.change.starting}
        value={date}
        max={today}
        onChange={(value) => {
          setDate(value);
          setBefore(undefined);
        }}
      />
      {before !== undefined && <BeforeCurrentMessage entryId={before.entryId} startedAt={before.date} />}
      <div className={fieldGroupClass}>
        <label htmlFor={noteId} className={labelClass}>
          {s.change.note}
        </label>
        <textarea
          id={noteId}
          className={`${fieldClass} min-h-24`}
          maxLength={TEXT_LIMITS.notes}
          placeholder={s.change.notePlaceholder}
          value={noteValue}
          onChange={(event) => {
            setNote(event.target.value);
            draft.save({ note: event.target.value });
          }}
        />
      </div>
      <button type="button" className={buttonClass('primary')} onClick={() => void save()}>
        {s.change.save}
      </button>
    </Sheet>
  );
}

function BeforeCurrentMessage({ entryId, startedAt }: { entryId: string; startedAt: string }) {
  const { clock } = useServices();
  return (
    <p className={metaClass} role="alert">
      {s.change.beforeCurrent(monthDayOf(startedAt, clock.tz()))}{' '}
      <Link to={`/progress/stage/entry/${entryId}`}>{s.change.editHistory}</Link>
    </p>
  );
}
