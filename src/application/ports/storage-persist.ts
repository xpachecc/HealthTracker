/** Persistent-storage request (ARCH §13): asked once after onboarding (spec 002); `/more` shows a note if not granted. */
export interface StoragePersist {
  /** Calls `navigator.storage.persist()` at most once and records the result in `meta.storagePersisted`. */
  request(): Promise<boolean>;
  /** Whether storage is currently persisted; false when the API is missing. */
  persisted(): Promise<boolean>;
}
