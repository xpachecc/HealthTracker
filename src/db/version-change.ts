// Older tab handling (ARCH §11.3 step 6): when a newer version of the app opens the database, this tab closes its
// connection (so the upgrade isn't blocked) and flags itself stale; the UI shows "A newer version is open. Reload to
// continue." (spec 001 AC16).
import type Dexie from 'dexie';

export interface StaleTabState {
  isStale(): boolean;
  /** Calls `listener` when the tab becomes stale. Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

export function watchVersionChange(db: Dexie): StaleTabState {
  let stale = false;
  const listeners = new Set<() => void>();

  db.on('versionchange', () => {
    db.close({ disableAutoOpen: true });
    if (!stale) {
      stale = true;
      for (const listener of listeners) listener();
    }
    return false; // handled: we closed the connection ourselves
  });

  return {
    isStale: () => stale,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
