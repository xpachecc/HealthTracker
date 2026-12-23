import { useSyncExternalStore } from 'react';
import type { StaleTabState } from '../../db/version-change';
import { appStrings } from '../strings';
import { buttonClass, cardClass } from '../../ui/classes';

/** AC16: when a newer version opens the database, this (older) tab shows a reload prompt instead of the app. */
export function StaleTabNotice({ state, onReload }: { state: StaleTabState; onReload(): void }) {
  const stale = useSyncExternalStore(state.subscribe, state.isStale);
  if (!stale) return null;
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-scrim p-4" role="alertdialog" aria-modal="true" aria-labelledby="stale-tab-message">
      <div className={`${cardClass} flex w-full max-w-content flex-col gap-4 py-6`}>
        <p id="stale-tab-message">{appStrings.staleTab.message}</p>
        <button type="button" className={buttonClass('primary')} onClick={onReload}>
          {appStrings.staleTab.reload}
        </button>
      </div>
    </div>
  );
}
