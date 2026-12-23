// "Back up" section of `/more/data` (spec 007 AC1, AC4, AC6, AC7, AC13): JSON backup and CSV spreadsheet export with the
// inline "Preparing your file…" state, "Backup ready." after a JSON backup, and the calm failure copy.
import { useState } from 'react';
import { useServices } from '../../../app/providers';
import { Snackbar } from '../../../ui/Snackbar';
import { useLastBackupLine } from '../hooks/useLastBackup';
import { dataTransferStrings as s } from '../strings';
import { buttonClass, headingClass, metaClass, sectionClass } from '../../../ui/classes';

type Status = 'idle' | 'preparing' | 'failed';

export function ExportSection() {
  const { services } = useServices();
  const lastBackup = useLastBackupLine();
  const [status, setStatus] = useState<Status>('idle');
  const [ready, setReady] = useState(false);

  const run = async (kind: 'json' | 'csv') => {
    setStatus('preparing');
    setReady(false);
    try {
      const result = kind === 'json' ? await services.export.exportJson() : await services.export.exportCsv();
      setStatus('idle');
      setReady(kind === 'json' && result.status !== 'cancelled');
    } catch {
      setStatus('failed');
    }
  };
  const busy = status === 'preparing';

  return (
    <section className={sectionClass} aria-labelledby="data-backup">
      <h2 id="data-backup" className={headingClass}>
        {s.backUp.heading}
      </h2>
      <button
        type="button"
        className={buttonClass('secondary')}
        disabled={busy}
        aria-describedby="data-json-hint"
        onClick={() => void run('json')}
      >
        {s.backUp.json}
      </button>
      <p id="data-json-hint" className={metaClass}>
        {s.backUp.jsonHint}
      </p>
      <button
        type="button"
        className={buttonClass('secondary')}
        disabled={busy}
        aria-describedby="data-csv-hint"
        onClick={() => void run('csv')}
      >
        {s.backUp.csv}
      </button>
      <p id="data-csv-hint" className={metaClass}>
        {s.backUp.csvHint}
      </p>
      <p role="status" className={metaClass}>
        {busy ? s.backUp.preparing : ''}
      </p>
      {status === 'failed' && <p role="alert">{s.backUp.failed}</p>}
      {lastBackup !== undefined && <p className={metaClass}>{lastBackup}</p>}
      <p className={metaClass}>{s.backUp.sharing}</p>
      {ready && <Snackbar message={s.backUp.ready} onDismiss={() => setReady(false)} />}
    </section>
  );
}
