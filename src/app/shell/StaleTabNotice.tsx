import { useSyncExternalStore } from 'react';
import type { StaleTabState } from '../../db/version-change';
import { appStrings } from '../strings';

/** AC16: when a newer version opens the database, this (older) tab shows a reload prompt instead of the app. */
export function StaleTabNotice({ state, onReload }: { state: StaleTabState; onReload(): void }) {
  const stale = useSyncExternalStore(state.subscribe, state.isStale);
  if (!stale) return null;
  return (
    <div className="app-stale-tab" role="alertdialog" aria-modal="true" aria-labelledby="stale-tab-message">
      <div className="app-stale-tab__panel">
        <p id="stale-tab-message">{appStrings.staleTab.message}</p>
        <button type="button" className="ui-button ui-button--primary" onClick={onReload}>
          {appStrings.staleTab.reload}
        </button>
      </div>
    </div>
  );
}
