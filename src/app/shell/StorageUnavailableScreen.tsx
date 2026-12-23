import { useEffect } from 'react';
import { appStrings, screenTitle } from '../strings';
import { messageScreenClass } from '../../ui/classes';

/** Full-screen message when IndexedDB is unavailable (spec 001 edge cases). No fallback storage. */
export function StorageUnavailableScreen() {
  useEffect(() => {
    document.title = screenTitle(appStrings.storageUnavailable.title);
  }, []);
  return (
    <main className={messageScreenClass}>
      <h1 className="text-title">{appStrings.storageUnavailable.title}</h1>
      <p>{appStrings.storageUnavailable.message}</p>
    </main>
  );
}
