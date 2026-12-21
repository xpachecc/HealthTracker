import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { SaveErrorBanner } from '../../../ui/SaveErrorBanner';
import { Snackbar } from '../../../ui/Snackbar';
import { foodStrings as s } from '../strings';
import { clearFoodUndo, pendingFoodUndo, type FoodLocationState } from './food-undo';

/** Snackbar with Undo for a food deleted on the edit screen (AC40). */
export function FoodUndoSnackbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const [failed, setFailed] = useState(0);
  const id = (location.state as FoodLocationState | null)?.foodUndo;
  const offer = pendingFoodUndo(id);
  const close = () => {
    if (id !== undefined) clearFoodUndo(id);
    navigate(location.pathname, { replace: true, state: null });
  };
  return (
    <>
      <SaveErrorBanner failures={failed} />
      {offer !== undefined && (
        <Snackbar
          message={offer.message}
          actionLabel={s.list.undo}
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
