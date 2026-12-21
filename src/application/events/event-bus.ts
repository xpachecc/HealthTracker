// Tiny typed in-process event bus (ARCH §7). Synchronous fan-out; a failing handler is isolated (logged without
// payload) so it never blocks other handlers or breaks the save that emitted the event.
import type { DomainEvent } from './domain-events';

export type EventHandler<E> = (event: E) => void | Promise<void>;

export interface EventBus<E extends { type: string }> {
  on<T extends E['type']>(type: T, handler: EventHandler<Extract<E, { type: T }>>): () => void;
  emit(event: E): void;
}

/** Log entry shape accepted by the app logger (`app/log.ts`): an event name and ids only, never data. */
export interface LogEntry {
  event: string;
  ids?: Record<string, string>;
}
export type Logger = (entry: LogEntry) => void;

const noopLogger: Logger = () => undefined;

export function createEventBus<E extends { type: string } = DomainEvent>(log: Logger = noopLogger): EventBus<E> {
  const handlers = new Map<string, Set<EventHandler<E>>>();

  const reportFailure = (type: string) => log({ event: 'event_handler_failed', ids: { eventType: type } });

  return {
    on(type, handler) {
      const set = handlers.get(type) ?? new Set<EventHandler<E>>();
      handlers.set(type, set);
      const entry = handler as EventHandler<E>;
      set.add(entry);
      return () => {
        set.delete(entry);
      };
    },
    emit(event) {
      for (const handler of [...(handlers.get(event.type) ?? [])]) {
        try {
          const result = handler(event);
          if (result instanceof Promise) result.catch(() => reportFailure(event.type));
        } catch {
          reportFailure(event.type);
        }
      }
    },
  };
}
