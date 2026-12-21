import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { SaveErrorBanner } from '../../../ui/SaveErrorBanner';
import { Snackbar } from '../../../ui/Snackbar';
import { dietStageStrings as s } from '../strings';
import { clearStageUndo, pendingStageUndo, type StageLocationState } from './stage-undo';

/** Snackbar with **Undo** (≥ 10 s, `role="status"`) for the last stage change or entry delete (AC9, AC11, AC21). */
export function StageUndoSnackbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const [failed, setFailed] = useState(0);
  const id = (location.state as StageLocationState | null)?.stageUndo;
  const offer = pendingStageUndo(id);

  const close = () => {
    if (id !== undefined) clearStageUndo(id);
    navigate(location.pathname, { replace: true, state: null });
  };

  return (
    <>
      <SaveErrorBanner failures={failed} />
      {offer !== undefined && (
        <Snackbar
          message={offer.message}
          actionLabel={s.change.undo}
          onAction={() => {
            close();
            offer.undo().catch(() => setFailed((n) => n + 1));
          }}
          onDismiss={close}
        />
      )}
    </>
  );
}
