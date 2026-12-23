import { useEffect, useState } from 'react';
import type { Clock } from '../../application/ports/clock';
import type { FileSink } from '../../application/ports/file-sink';
import { localDateOf } from '../../domain/dates/local-date';
import { appStrings, screenTitle } from '../strings';
import { buttonClass, messageScreenClass, metaClass } from '../../ui/classes';

export interface RecoveryScreenProps {
  /** Reads the old database raw (db/recovery.ts) — never writes or deletes. */
  readEnvelope(): Promise<unknown>;
  fileSink: FileSink;
  clock: Clock;
}

type Status = 'idle' | 'working' | 'done' | 'failed';

/** Shown when a schema upgrade fails (AC15): "Your data is safe. Export a copy." with a working Export copy button. */
export function RecoveryScreen({ readEnvelope, fileSink, clock }: RecoveryScreenProps) {
  const [status, setStatus] = useState<Status>('idle');
  const copy = appStrings.recovery;

  useEffect(() => {
    document.title = screenTitle(copy.title);
  }, [copy.title]);

  const exportCopy = async () => {
    setStatus('working');
    try {
      const envelope = await readEnvelope();
      const date = localDateOf(clock.now(), clock.tz());
      const mime = 'application/json';
      const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: mime });
      const result = await fileSink.save({ name: `healthtracker-backup-${date}.json`, mime, blob });
      setStatus(result === 'cancelled' ? 'idle' : 'done');
    } catch {
      setStatus('failed');
    }
  };

  return (
    <main className={messageScreenClass}>
      <h1 className="text-title">{copy.title}</h1>
      <p>{copy.message}</p>
      <button type="button" className={buttonClass('primary')} onClick={() => void exportCopy()} disabled={status === 'working'}>
        {copy.exportCopy}
      </button>
      <p role="status" className={metaClass}>
        {status === 'done' ? copy.exported : status === 'failed' ? copy.failed : ''}
      </p>
    </main>
  );
}
