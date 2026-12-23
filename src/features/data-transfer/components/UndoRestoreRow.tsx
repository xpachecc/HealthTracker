// "Undo last restore (<date>)" (spec 007 AC36, AC37): shown only while a `pre_import` backup is kept; confirm in a sheet,
// then `ImportService.undoLastRestore()`.
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useServices } from '../../../app/providers';
import { Sheet } from '../../../ui/Sheet';
import { Snackbar } from '../../../ui/Snackbar';
import { displayInstantDate } from '../format-date';
import { dataTransferStrings as s } from '../strings';
import { buttonClass } from '../../../ui/classes';

export function UndoRestoreRow() {
  const { services, clock } = useServices();
  const backup = useLiveQuery(() => services.import.latestPreImportBackup(), [services.import]);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | undefined>(undefined);

  const undo = async () => {
    setBusy(true);
    const outcome = await services.import.undoLastRestore();
    setBusy(false);
    setConfirming(false);
    setMessage(
      outcome.kind === 'restored' ? s.undo.done : outcome.kind === 'no_space' ? s.outcome.noSpace : s.outcome.failed,
    );
  };

  return (
    <>
      {backup !== undefined && (
        <button type="button" className={buttonClass('secondary')} onClick={() => setConfirming(true)}>
          {s.undo.row(displayInstantDate(backup.createdAt, clock.tz()))}
        </button>
      )}
      <Sheet open={confirming} title={s.undo.title} closeLabel={s.undo.cancel} onClose={() => setConfirming(false)}>
        <p>{s.undo.body}</p>
        <button type="button" className={buttonClass('primary')} disabled={busy} onClick={() => void undo()}>
          {s.undo.confirm}
        </button>
      </Sheet>
      {message !== undefined && <Snackbar message={message} onDismiss={() => setMessage(undefined)} />}
    </>
  );
}
