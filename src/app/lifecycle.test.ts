import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DomainEvent } from '../application/events/domain-events';
import { createEventBus } from '../application/events/event-bus';
import { createReconciler } from '../application/reconcile';
import { FixedClock } from '../test/utils/FixedClock';
import { startLifecycle } from './lifecycle';

function fakeEnvironment() {
  const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState });
  const win = new EventTarget();
  const setVisibility = (state: DocumentVisibilityState) => {
    doc.visibilityState = state;
    doc.dispatchEvent(new Event('visibilitychange'));
  };
  return { doc, win, setVisibility };
}

// Starts at 23:00 on 2026-10-24 in America/Chicago (UTC−5).
function setup(clock = new FixedClock('2026-10-25T04:00:00.000Z', 'America/Chicago')) {
  const events = createEventBus<DomainEvent>();
  const emitted: DomainEvent[] = [];
  for (const type of ['app.started', 'day.rolledOver', 'network.online'] as const) events.on(type, (event) => void emitted.push(event));
  const reconciler = { run: vi.fn(async () => undefined) };
  const env = fakeEnvironment();
  const stop = startLifecycle({ events, reconciler, clock, doc: env.doc, win: env.win });
  return { clock, emitted, reconciler, stop, ...env };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('lifecycle (AC41)', () => {
  it('emits app.started and runs reconcile("app.started") once on start', () => {
    const { emitted, reconciler } = setup();
    expect(emitted).toEqual([{ type: 'app.started' }]);
    expect(reconciler.run).toHaveBeenCalledTimes(1);
    expect(reconciler.run).toHaveBeenCalledWith('app.started');
  });

  it('becoming visible on the same local date does nothing', () => {
    const { emitted, reconciler, setVisibility, clock } = setup();
    setVisibility('hidden');
    clock.advance(30 * 60 * 1000); // 23:30 local, same day
    setVisibility('visible');
    expect(emitted).toHaveLength(1);
    expect(reconciler.run).toHaveBeenCalledTimes(1);
  });

  it('emits day.rolledOver with the new local date when visible after midnight (FixedClock across midnight)', () => {
    const { emitted, reconciler, setVisibility, clock } = setup();
    setVisibility('hidden');
    clock.advance(60 * 60 * 1000); // 2026-10-25 00:00 America/Chicago
    setVisibility('visible');

    expect(emitted.at(-1)).toEqual({ type: 'day.rolledOver', localDate: '2026-10-25' });
    expect(reconciler.run).toHaveBeenLastCalledWith('day.rolledOver');

    setVisibility('hidden');
    setVisibility('visible');
    expect(emitted.filter((event) => event.type === 'day.rolledOver')).toHaveLength(1);
  });

  it('does not roll over while hidden', () => {
    const { emitted, setVisibility, clock } = setup();
    clock.advance(3 * 60 * 60 * 1000);
    setVisibility('hidden');
    expect(emitted.filter((event) => event.type === 'day.rolledOver')).toHaveLength(0);
  });

  it('emits network.online and runs reconcile("network.online") on the online event', () => {
    const { emitted, reconciler, win } = setup();
    win.dispatchEvent(new Event('online'));
    expect(emitted.at(-1)).toEqual({ type: 'network.online' });
    expect(reconciler.run).toHaveBeenLastCalledWith('network.online');
  });

  it('stop() removes the listeners', () => {
    const { emitted, win, stop } = setup();
    stop();
    win.dispatchEvent(new Event('online'));
    expect(emitted).toHaveLength(1);
  });

  it('with the real reconciler, a burst of online events runs the jobs once (500 ms debounce)', async () => {
    vi.useFakeTimers();
    const events = createEventBus<DomainEvent>();
    const reconciler = createReconciler({ modules: { isEnabled: () => true } });
    const job = vi.fn();
    reconciler.register({ id: 'job', moduleId: 'goals', run: job });
    const { doc, win } = fakeEnvironment();
    startLifecycle({ events, reconciler, clock: new FixedClock(), doc, win });

    win.dispatchEvent(new Event('online'));
    win.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(500);

    expect(job.mock.calls.map(([trigger]) => trigger).sort()).toEqual(['app.started', 'network.online']);
  });
});
