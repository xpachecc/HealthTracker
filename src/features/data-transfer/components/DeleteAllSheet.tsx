// "Delete all my data" (spec 007 AC38–AC40, UX §6.12): a sheet with the AC38 copy, [Export backup first], the
// "Type DELETE to confirm" field and [Delete permanently] (`--danger`), enabled only when the trimmed input equals
// DELETE (any case). Success reloads to `/welcome` (DataService); other open tabs or a pending delete show the AC40
// copy (final review B-1).
import { useId, useState } from 'react';
import { useServices } from '../../../app/providers';
import { DeletePendingError, OtherTabsOpenError } from '../../../application/data/data-service';
import { Sheet } from '../../../ui/Sheet';
import { dataTransferStrings as s } from '../strings';
import { buttonClass, fieldClass, labelClass, metaClass } from '../../../ui/classes';

export function isDeleteConfirmed(input: string): boolean {
  return input.trim().toUpperCase() === s.deleteAll.confirmWord;
}

type Status = 'idle' | 'exporting' | 'deleting' | 'exportFailed' | 'otherTabs' | 'pending' | 'failed';

export function DeleteAllSheet({ open, onClose }: { open: boolean; onClose(): void }) {
  const { services } = useServices();
  const inputId = useId();
  const [input, setInput] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  // `pending`: the delete is under way and finishes when the other tabs close — nothing else may start.
  const busy = status === 'exporting' || status === 'deleting' || status === 'pending';

  const exportFirst = async () => {
    setStatus('exporting');
    try {
      await services.export.exportJson();
      setStatus('idle');
    } catch {
      setStatus('exportFailed');
    }
  };
  const deleteAll = async () => {
    setStatus('deleting');
    try {
      await services.data.deleteAll();
    } catch (error) {
      setStatus(error instanceof OtherTabsOpenError ? 'otherTabs' : error instanceof DeletePendingError ? 'pending' : 'failed');
    }
  };
  const close = () => {
    setInput('');
    setStatus('idle');
    onClose();
  };
  const message =
    status === 'otherTabs'
      ? s.deleteAll.otherTabs
      : status === 'pending'
        ? s.deleteAll.pending
        : status === 'failed'
        ? s.deleteAll.failed
        : status === 'exportFailed'
          ? s.backUp.failed
          : undefined;

  return (
    <Sheet open={open} title={s.deleteAll.title} closeLabel={s.deleteAll.close} onClose={close}>
      <p>{s.deleteAll.body}</p>
      <button
        type="button"
        className={buttonClass('secondary')}
        disabled={busy}
        onClick={() => void exportFirst()}
      >
        {s.deleteAll.exportFirst}
      </button>
      <label htmlFor={inputId} className={labelClass}>
        {s.deleteAll.typeLabel}
      </label>
      <input
        id={inputId}
        className={fieldClass}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        value={input}
        onChange={(event) => setInput(event.target.value)}
      />
      <p role="status" className={metaClass}>
        {status === 'exporting' ? s.backUp.preparing : status === 'deleting' ? s.deleteAll.deleting : ''}
      </p>
      {message !== undefined && <p role="alert">{message}</p>}
      <button
        type="button"
        className={buttonClass('danger')}
        disabled={busy || !isDeleteConfirmed(input)}
        onClick={() => void deleteAll()}
      >
        {s.deleteAll.confirm}
      </button>
    </Sheet>
  );
}
