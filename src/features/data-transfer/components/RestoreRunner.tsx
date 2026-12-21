// Restore outcome (spec 007 AC22, AC25, AC26; B5): runs `ImportService.commit` after the preview is confirmed, shows
// "Restoring…" meanwhile and the outcome copy; on success the app goes to the outcome route (`/today`, or
// `/setup/surgery` when the file had no profile — spec 002 AC2) with "Restored. N meals, …" on Today.
import { useCallback, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import type { ImportOutcome, ImportPreview } from '../../../application/transfer/import-service';
import { Snackbar } from '../../../ui/Snackbar';
import { restoredFlash } from '../restored-flash';
import { dataTransferStrings as s } from '../strings';

type RunStatus =
  { kind: 'idle' } | { kind: 'running' } | { kind: 'done'; outcome: Exclude<ImportOutcome, { kind: 'restored' }> };

export function useRestoreRunner() {
  const { services } = useServices();
  const navigate = useNavigate();
  const [status, setStatus] = useState<RunStatus>({ kind: 'idle' });

  const run = useCallback(
    async (preview: ImportPreview, opts: { userBackupFirst: boolean }) => {
      setStatus({ kind: 'running' });
      const outcome = await services.import.commit(preview, opts);
      if (outcome.kind !== 'restored') {
        setStatus({ kind: 'done', outcome });
        return;
      }
      const { meals, symptoms, checkIns } = outcome.counts;
      restoredFlash.set({ meals, symptoms, checkIns });
      navigate(outcome.route, { replace: true });
    },
    [services.import, navigate],
  );

  return { status, run, dismiss: () => setStatus({ kind: 'idle' }) };
}

const MESSAGES = { cancelled: s.outcome.cancelled, failed: s.outcome.failed, no_space: s.outcome.noSpace } as const;

/** "Restoring…" while the commit runs; the outcome copy when it didn't restore. */
export function RestoreStatus({ status, onDismiss }: { status: RunStatus; onDismiss(): void }) {
  if (status.kind === 'running') return <p role="status">{s.outcome.restoring}</p>;
  if (status.kind === 'done') return <Snackbar message={MESSAGES[status.outcome.kind]} onDismiss={onDismiss} />;
  return null;
}

/** Today card slot: "Restored. N meals, N symptoms, N check-ins." after a successful restore. */
export function RestoredSnackbar() {
  const restored = useSyncExternalStore(restoredFlash.subscribe, restoredFlash.get);
  if (restored === undefined) return null;
  return (
    <Snackbar
      message={s.outcome.restored(restored.meals, restored.symptoms, restored.checkIns)}
      onDismiss={() => restoredFlash.set(undefined)}
    />
  );
}
