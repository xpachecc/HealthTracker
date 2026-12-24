import { useSyncExternalStore } from 'react';
import { pwaUpdates, type PwaUpdates } from './register';
import { pwaStrings } from './strings';
import { buttonClass, cardClass } from '../../ui/classes';

/** Non-modal row on `/more` (UX §7): "An update is ready. [Restart app]". Never reloads without the tap. */
export function UpdateRow({ updates = pwaUpdates }: { updates?: PwaUpdates }) {
  const available = useSyncExternalStore(updates.subscribe, updates.isUpdateAvailable);
  if (!available) return null;
  return (
    <div className={`${cardClass} mb-4 flex flex-wrap items-center justify-between gap-3`} role="status">
      <span>{pwaStrings.updateReady}</span>
      <button type="button" className={buttonClass('secondary')} onClick={() => void updates.applyUpdate()}>
        {pwaStrings.restart}
      </button>
    </div>
  );
}
