// Dev logger (spec 001 Safety & privacy): accepts only `{event, ids}` — an event name and string ids — so health data
// can never reach the console. Anything else is rejected and not logged. Silent in production builds.
import type { LogEntry, Logger } from '../application/events/event-bus';

const ALLOWED_KEYS = new Set(['event', 'ids']);

export function isSafeLogEntry(entry: unknown): entry is LogEntry {
  if (typeof entry !== 'object' || entry === null) return false;
  const record = entry as Record<string, unknown>;
  if (!Object.keys(record).every((key) => ALLOWED_KEYS.has(key))) return false;
  if (typeof record.event !== 'string' || record.event.length === 0) return false;
  if (record.ids === undefined) return true;
  if (typeof record.ids !== 'object' || record.ids === null || Array.isArray(record.ids)) return false;
  return Object.values(record.ids).every((value) => typeof value === 'string');
}

export interface DevLoggerOptions {
  enabled?: boolean;
  write?: (entry: LogEntry) => void;
}

// The only console use in the app: guarded by the shape check above and dev-only.
// eslint-disable-next-line no-console
const consoleWrite = (entry: LogEntry) => console.debug('[healthtracker]', entry.event, entry.ids ?? {});

/** Returns a logger that writes only safe `{event, ids}` entries; returns whether the entry was accepted. */
export function createDevLogger({ enabled = import.meta.env.DEV, write = consoleWrite }: DevLoggerOptions = {}): Logger & ((entry: unknown) => boolean) {
  return (entry: unknown): boolean => {
    if (!isSafeLogEntry(entry)) return false;
    if (enabled) write({ event: entry.event, ...(entry.ids ? { ids: { ...entry.ids } } : {}) });
    return true;
  };
}
