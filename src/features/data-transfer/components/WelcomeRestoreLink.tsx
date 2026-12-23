// "Restore from a backup" on `/welcome` (spec 002 AC1, spec 007 AC14, B7, Q-007-5): pick → preview → Restore with
// Replace only and no backup checkbox (nothing on the device to keep), then the outcome route.
import { useImportPreview } from '../hooks/useImportPreview';
import { dataTransferStrings as s } from '../strings';
import { RestorePreviewSheet } from './RestorePreviewSheet';
import { RestoreStatus, useRestoreRunner } from './RestoreRunner';
import { buttonClass } from '../../../ui/classes';

export function WelcomeRestoreLink() {
  const preview = useImportPreview();
  const runner = useRestoreRunner();
  return (
    <>
      <button
        type="button"
        className={buttonClass('text')}
        disabled={runner.status.kind === 'running'}
        onClick={() => void preview.pick()}
      >
        {s.welcome.restore}
      </button>
      <RestorePreviewSheet
        state={preview.state}
        replaceOnly
        onModeChange={preview.setMode}
        onClose={preview.close}
        onConfirm={(confirmed) => {
          preview.close();
          void runner.run(confirmed, { userBackupFirst: false });
        }}
      />
      <RestoreStatus status={runner.status} onDismiss={runner.dismiss} />
    </>
  );
}
