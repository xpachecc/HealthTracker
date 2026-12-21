import type { StoragePersist } from '../application/ports/storage-persist';

export interface StoragePersistDeps {
  /** Defaults to `navigator.storage` (may be missing in older browsers). */
  storage?: Partial<Pick<StorageManager, 'persist' | 'persisted'>>;
  /** Stores the request result (the composition root writes `meta.storagePersisted`). */
  recordResult(persisted: boolean): Promise<void>;
}

export function createStoragePersist({
  storage = globalThis.navigator?.storage,
  recordResult,
}: StoragePersistDeps): StoragePersist {
  let requested: Promise<boolean> | undefined;

  return {
    request() {
      const persist = storage?.persist?.bind(storage);
      if (!persist) return Promise.resolve(false); // API missing: no-op
      requested ??= persist().then(async (granted) => {
        await recordResult(granted);
        return granted;
      });
      return requested;
    },
    async persisted() {
      const persisted = storage?.persisted?.bind(storage);
      return persisted ? persisted() : false;
    },
  };
}
