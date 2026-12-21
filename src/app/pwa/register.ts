// Prompt-based service-worker updates (AC30, ADR-0011): a waiting worker only sets `updateAvailable`; the app never
// reloads on its own — only when the user taps "Restart app".
import { registerSW } from 'virtual:pwa-register';

type RegisterFn = typeof registerSW;

export interface PwaUpdates {
  isUpdateAvailable(): boolean;
  subscribe(listener: () => void): () => void;
  /** Registers the service worker; `onNeedRefresh` flips `updateAvailable`. */
  register(register?: RegisterFn): void;
  /** Activates the waiting worker and reloads (`updateSW(true)`). Only called from the user's tap. */
  applyUpdate(): Promise<void>;
}

export function createPwaUpdates(): PwaUpdates {
  let available = false;
  let updateSW: ((reloadPage?: boolean) => Promise<void>) | undefined;
  const listeners = new Set<() => void>();

  return {
    isUpdateAvailable: () => available,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    register(register = registerSW) {
      updateSW = register({
        onNeedRefresh() {
          available = true;
          for (const listener of [...listeners]) listener();
        },
      });
    },
    async applyUpdate() {
      await updateSW?.(true);
    },
  };
}

/** The app's single update store (registered at startup in bootstrap). */
export const pwaUpdates = createPwaUpdates();
