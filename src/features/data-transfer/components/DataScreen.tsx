// `/more/data` — Your data (spec 007 S1–S7, UX §6.12): back up (JSON / CSV), last backup, restore from a file with
// its preview sheet, undo last restore, delete all my data. Nothing about file contents ever goes in the URL (the
// preview and the delete confirmation are sheets on this route).
import { useState } from 'react';
import { ScreenHeading } from '../../../app/shell/ScreenHeading';
import { useImportPreview } from '../hooks/useImportPreview';
import { dataTransferStrings as s } from '../strings';
import { DeleteAllSheet } from './DeleteAllSheet';
import { ExportSection } from './ExportSection';
import { RestorePreviewSheet } from './RestorePreviewSheet';
import { RestoreStatus, useRestoreRunner } from './RestoreRunner';
import { UndoRestoreRow } from './UndoRestoreRow';
import { buttonClass, headingClass, sectionClass } from '../../../ui/classes';

export function DataScreen() {
  const preview = useImportPreview();
  const runner = useRestoreRunner();
  const [deleting, setDeleting] = useState(false);
  return (
    <>
      <ScreenHeading name={s.screens.data} lead={{ parent: '/more' }} />
      <p>{s.intro}</p>
      <ExportSection />
      <section className={sectionClass} aria-labelledby="data-restore">
        <h2 id="data-restore" className={headingClass}>
          {s.restore.heading}
        </h2>
        <button
          type="button"
          className={buttonClass('secondary')}
          disabled={runner.status.kind === 'running'}
          onClick={() => void preview.pick()}
        >
          {s.restore.button}
        </button>
        <RestoreStatus status={runner.status} onDismiss={runner.dismiss} />
        <UndoRestoreRow />
      </section>
      <section className={sectionClass} aria-labelledby="data-delete">
        <h2 id="data-delete" className={headingClass}>
          {s.deleteAll.heading}
        </h2>
        <button
          type="button"
          className={`${buttonClass('danger-text')} c-flush`}
          onClick={() => setDeleting(true)}
        >
          {s.deleteAll.button}
        </button>
      </section>
      <DeleteAllSheet open={deleting} onClose={() => setDeleting(false)} />
      <RestorePreviewSheet
        state={preview.state}
        onModeChange={preview.setMode}
        onClose={preview.close}
        onConfirm={(confirmed, opts) => {
          preview.close();
          void runner.run(confirmed, opts);
        }}
      />
    </>
  );
}
