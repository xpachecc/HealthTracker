// App lifecycle triggers (spec 001 AC41): emits app.started on boot, day.rolledOver when the app becomes visible on a
// new local date, network.online on `online` — each followed by one reconcile.run(trigger).
import type { DomainEvent } from '../application/events/domain-events';
import type { EventBus } from '../application/events/event-bus';
import type { Clock } from '../application/ports/clock';
import type { Reconciler, ReconcileTrigger } from '../application/reconcile';
import { localDateOf } from '../domain/dates/local-date';

type Listenable = Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;

export interface LifecycleDeps {
  events: EventBus<DomainEvent>;
  reconciler: Pick<Reconciler, 'run'>;
  clock: Clock;
  doc?: Listenable & { readonly visibilityState: DocumentVisibilityState };
  win?: Listenable;
}

/** Starts listening; returns a stop function. */
export function startLifecycle({ events, reconciler, clock, doc = document, win = window }: LifecycleDeps): () => void {
  const today = () => localDateOf(clock.now(), clock.tz());
  let lastSeenDate = today();

  const reconcile = (trigger: ReconcileTrigger) => {
    // Reconcile failures are logged per job inside the reconciler; nothing to surface here.
    reconciler.run(trigger).catch(() => undefined);
  };

  const onVisibilityChange = () => {
    if (doc.visibilityState !== 'visible') return;
    const date = today();
    if (date === lastSeenDate) return;
    lastSeenDate = date;
    events.emit({ type: 'day.rolledOver', localDate: date });
    reconcile('day.rolledOver');
  };

  const onOnline = () => {
    events.emit({ type: 'network.online' });
    reconcile('network.online');
  };

  doc.addEventListener('visibilitychange', onVisibilityChange);
  win.addEventListener('online', onOnline);

  events.emit({ type: 'app.started' });
  reconcile('app.started');

  return () => {
    doc.removeEventListener('visibilitychange', onVisibilityChange);
    win.removeEventListener('online', onOnline);
  };
}
