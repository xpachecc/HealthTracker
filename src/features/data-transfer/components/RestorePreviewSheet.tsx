// Restore preview (spec 007 AC14–AC20, AC32, AC34; UX §6.12): rejections with their copy, or the file summary, counts,
// date range, warnings, mode (Replace default / Combine) and "Save a backup of current data first" (hidden on a device
// without user data). Nothing is written until Restore.
import { useState } from 'react';
import { useServices } from '../../../app/providers';
import type { ImportPreview } from '../../../application/transfer/import-service';
import type { ImportMode } from '../../../domain/merge/validate';
import { Sheet } from '../../../ui/Sheet';
import { displayInstantDate, displayLocalDate } from '../format-date';
import type { PreviewState } from '../hooks/useImportPreview';
import { dataTransferStrings as s } from '../strings';
import { ProblemList } from './ProblemList';
import { buttonClass, choiceRowClass, labelClass, metaClass } from '../../../ui/classes';

export interface RestorePreviewSheetProps {
  state: PreviewState;
  /** `/welcome`: Replace only, no mode choice and no backup checkbox (B7, Q-007-5). */
  replaceOnly?: boolean;
  onModeChange(mode: ImportMode): void;
  onClose(): void;
  onConfirm(preview: ImportPreview, opts: { userBackupFirst: boolean }): void;
}

interface PreviewBodyProps extends Pick<RestorePreviewSheetProps, 'onModeChange' | 'onConfirm'> {
  preview: ImportPreview;
  mode: ImportMode;
  backupFirst: boolean;
  setBackupFirst(value: boolean): void;
  replaceOnly: boolean;
}

function PreviewBody({
  preview,
  mode,
  onModeChange,
  onConfirm,
  backupFirst,
  setBackupFirst,
  replaceOnly,
}: PreviewBodyProps) {
  const { clock } = useServices();
  const m = preview.model;
  const counts = (Object.keys(s.restore.counts) as (keyof typeof s.restore.counts)[]).map((key) =>
    s.restore.counts[key](m.counts[key]),
  );
  const warnings = [
    m.warningCount > 0 ? s.restore.danglingWarning(m.warningCount) : undefined,
    mode === 'merge' && m.stageAdjustments > 0 ? s.restore.stageWarning(m.stageAdjustments) : undefined,
    mode === 'replace' && m.hasDrafts ? s.restore.draftsWarning : undefined,
  ].filter((w): w is string => w !== undefined);
  const noop = mode === 'merge' && m.isNoop;
  const showChoices = m.hasUserRows && !replaceOnly;

  return (
    <>
      <p>{s.restore.file(m.fileName)}</p>
      <p className={metaClass}>{s.restore.exported(displayInstantDate(m.exportedAt, clock.tz()), m.formatVersion)}</p>
      <p>
        {s.restore.contains} {counts.join(' · ')}
      </p>
      {m.dateRange && (
        <p className={metaClass}>
          {s.restore.dateRange(displayLocalDate(m.dateRange.from), displayLocalDate(m.dateRange.to))}
        </p>
      )}
      {warnings.map((warning) => (
        <p key={warning}>{warning}</p>
      ))}
      {showChoices && (
        <>
          <fieldset className="min-w-0">
            <legend className={labelClass}>{s.restore.modeLegend}</legend>
            {(['replace', 'merge'] as const).map((value) => (
              <label key={value} className={choiceRowClass}>
                <input type="radio" name="restore-mode" checked={mode === value} onChange={() => onModeChange(value)} />
                {value === 'replace' ? s.restore.replace : s.restore.merge}
              </label>
            ))}
          </fieldset>
          <label className={choiceRowClass}>
            <input type="checkbox" checked={backupFirst} onChange={(event) => setBackupFirst(event.target.checked)} />
            {s.restore.backupFirst}
          </label>
        </>
      )}
      {noop && <p id="restore-noop">{s.restore.nothingNew}</p>}
      <button
        type="button"
        className={buttonClass('primary')}
        disabled={noop}
        aria-describedby={noop ? 'restore-noop' : undefined}
        onClick={() => onConfirm(preview, { userBackupFirst: showChoices && backupFirst })}
      >
        {s.restore.confirm}
      </button>
    </>
  );
}

export function RestorePreviewSheet({
  state,
  replaceOnly = false,
  onModeChange,
  onClose,
  onConfirm,
}: RestorePreviewSheetProps) {
  const open = state.status !== 'closed';
  // Kept here so the choice survives the re-inspection a mode change triggers.
  const [backupFirst, setBackupFirst] = useState(true);
  let body = <p role="status">{s.restore.reading}</p>;
  if (state.status === 'done') {
    const { result } = state;
    if (result.kind === 'preview') {
      body = (
        <PreviewBody
          preview={result}
          mode={state.mode}
          onModeChange={onModeChange}
          onConfirm={onConfirm}
          backupFirst={backupFirst}
          setBackupFirst={setBackupFirst}
          replaceOnly={replaceOnly}
        />
      );
    } else if (result.reason === 'problems') {
      body = <ProblemList problems={result.problems} count={result.problemCount} />;
    } else {
      body = <p role="alert">{result.reason === 'newer' ? s.restore.newer : s.restore.invalid}</p>;
    }
  }
  return (
    <Sheet open={open} title={s.restore.title} closeLabel={s.restore.close} onClose={onClose}>
      {body}
    </Sheet>
  );
}
