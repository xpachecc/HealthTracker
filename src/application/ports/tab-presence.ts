// Port (final review B-1): are other HealthTracker tabs or windows open on this device? Implemented by
// `infra/tab-presence.ts` (shared Web Lock per app instance; BroadcastChannel ping as fallback).
export interface TabPresence {
  /** Announces this instance (call once at startup). */
  register(): void;
  othersOpen(): Promise<boolean>;
}
