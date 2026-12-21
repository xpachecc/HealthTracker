// "Delete all my data" (spec 007 B6, S7, AC39–AC41; final review B-1): a hard, confirmed delete of the whole database —
// every user table plus `secrets` (the AI key), `backups`, `drafts` and `meta` — then local/session storage and
// non-precache caches, and a reload to `/welcome`. The next open creates a new `meta.deviceId`.
// An IndexedDB delete can't be cancelled, so other open tabs are detected first: then nothing starts and this tab keeps
// working. If a delete still gets blocked (a tab opened in between), it is reported as pending — it finishes when the
// other tabs close, and this tab then reloads to `/welcome`.

/** Other HealthTracker tabs are open: "Close other HealthTracker tabs, then try again. Nothing was deleted." */
export class OtherTabsOpenError extends Error {
  override readonly name = 'OtherTabsOpenError';
  constructor() {
    super('Other app tabs are open');
  }
}

/** The delete started but another tab holds the database: it completes when that tab closes. */
export class DeletePendingError extends Error {
  override readonly name = 'DeletePendingError';
  constructor() {
    super('Delete pending until other app tabs close');
  }
}

export interface DataServiceDeps {
  /** Other app tabs/windows open on this device (TabPresence port). */
  othersOpen(): Promise<boolean>;
  /** Closes and deletes the database, clears storage and caches (`db/reset.ts`). */
  reset(): Promise<{ status: 'deleted' } | { status: 'pending'; done: Promise<void> }>;
  /** Full reload to a path (`location.replace`). */
  replaceLocation(path: '/welcome'): void;
}

export class DataService {
  constructor(private readonly deps: DataServiceDeps) {}

  async deleteAll(): Promise<void> {
    if (await this.deps.othersOpen()) throw new OtherTabsOpenError();
    const result = await this.deps.reset();
    if (result.status === 'pending') {
      void result.done.then(() => this.deps.replaceLocation('/welcome'));
      throw new DeletePendingError();
    }
    this.deps.replaceLocation('/welcome');
  }
}
