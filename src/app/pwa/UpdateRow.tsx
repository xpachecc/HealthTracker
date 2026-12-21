import { useSyncExternalStore } from 'react';
import { pwaUpdates, type PwaUpdates } from './register';
import { pwaStrings } from './strings';

/** Non-modal row on `/more` (UX §7): "An update is ready. [Restart app]". Never reloads without the tap. */
export function UpdateRow({ updates = pwaUpdates }: { updates?: PwaUpdates }) {
  const available = useSyncExternalStore(updates.subscribe, updates.isUpdateAvailable);
  if (!available) return null;
  return (
    <div className="app-update-row" role="status">
      <span>{pwaStrings.updateReady}</span>
      <button type="button" className="ui-button ui-button--secondary" onClick={() => void updates.applyUpdate()}>
        {pwaStrings.restart}
      </button>
    </div>
  );
}
