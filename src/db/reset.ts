// "Delete all my data" sequence (ARCH §12; spec 007 B6, AC39–AC41): close the DB → delete it → clear localStorage and
// sessionStorage → delete every Cache Storage entry except the Workbox precache (the app shell holds no data and keeps
// the app working offline). Other tabs close their connection on `versionchange` (db/version-change.ts); a tab that
// doesn't (frozen, older bundle) keeps the delete pending until it closes — see `ResetResult`.
import type Dexie from 'dexie';

export const PRECACHE_PREFIX = 'workbox-precache';
export const DELETE_BLOCKED_TIMEOUT_MS = 3000;

export interface ResetEnvironment {
  localStorage?: Pick<Storage, 'clear'>;
  sessionStorage?: Pick<Storage, 'clear'>;
  caches?: Pick<CacheStorage, 'keys' | 'delete'>;
}

/**
 * `deleted`: done. `pending`: another connection still holds the database after `blockedTimeoutMs`. An IndexedDB delete
 * can't be cancelled, so it completes when that connection closes; `done` then clears storage and caches too.
 */
export type ResetResult = { status: 'deleted' } | { status: 'pending'; done: Promise<void> };

const browserEnvironment = (): ResetEnvironment => ({
  localStorage: globalThis.localStorage,
  sessionStorage: globalThis.sessionStorage,
  caches: globalThis.caches,
});

/** Cache Storage keys that may be deleted: everything except the Workbox precache. */
export function deletableCacheKeys(keys: readonly string[]): string[] {
  return keys.filter((key) => !key.startsWith(PRECACHE_PREFIX));
}

async function clearStorage(env: ResetEnvironment): Promise<void> {
  env.localStorage?.clear();
  env.sessionStorage?.clear();
  if (env.caches) {
    const keys = await env.caches.keys();
    await Promise.all(deletableCacheKeys(keys).map((key) => env.caches?.delete(key)));
  }
}

/**
 * Closes this tab's connection and deletes the database. Callers check for other open tabs first (final review B-1),
 * so a block here is a race; it is reported truthfully as `pending`, never as "nothing deleted".
 */
export async function resetAllData(
  db: Dexie,
  env: ResetEnvironment = browserEnvironment(),
  blockedTimeoutMs = DELETE_BLOCKED_TIMEOUT_MS,
): Promise<ResetResult> {
  db.close({ disableAutoOpen: true });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const blocked = new Promise<'blocked'>((resolve) => {
    timer = setTimeout(() => resolve('blocked'), blockedTimeoutMs);
  });
  const deleted = db.delete({ disableAutoOpen: true }).then(() => 'deleted' as const);
  const result = await Promise.race([deleted, blocked]);
  clearTimeout(timer);
  if (result === 'blocked') return { status: 'pending', done: deleted.then(() => clearStorage(env)) };
  await clearStorage(env);
  return { status: 'deleted' };
}
