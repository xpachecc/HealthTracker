import { describe, expect, it, vi } from 'vitest';
import type { DomainEvent } from './domain-events';
import { createEventBus } from './event-bus';

describe('event bus (AC40)', () => {
  it('delivers events to handlers of that type only', () => {
    const bus = createEventBus<DomainEvent>();
    const onSettings = vi.fn();
    const onOnline = vi.fn();
    bus.on('settings.updated', onSettings);
    bus.on('network.online', onOnline);

    bus.emit({ type: 'settings.updated' });

    expect(onSettings).toHaveBeenCalledWith({ type: 'settings.updated' });
    expect(onOnline).not.toHaveBeenCalled();
  });

  it('a throwing handler does not prevent other handlers and is logged without payload', () => {
    const log = vi.fn();
    const bus = createEventBus<DomainEvent>(log);
    const after = vi.fn();
    bus.on('day.rolledOver', () => {
      throw new Error('handler bug with secret data');
    });
    bus.on('day.rolledOver', after);

    expect(() => bus.emit({ type: 'day.rolledOver', localDate: '2026-10-24' })).not.toThrow();
    expect(after).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith({ event: 'event_handler_failed', ids: { eventType: 'day.rolledOver' } });
    expect(JSON.stringify(log.mock.calls)).not.toContain('secret');
  });

  it('a rejecting async handler is isolated and logged', async () => {
    const log = vi.fn();
    const bus = createEventBus<DomainEvent>(log);
    const after = vi.fn();
    bus.on('app.started', async () => {
      throw new Error('async bug');
    });
    bus.on('app.started', after);

    bus.emit({ type: 'app.started' });
    await Promise.resolve();
    await Promise.resolve();

    expect(after).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith({ event: 'event_handler_failed', ids: { eventType: 'app.started' } });
  });

  it('unsubscribe stops delivery', () => {
    const bus = createEventBus<DomainEvent>();
    const handler = vi.fn();
    const off = bus.on('network.online', handler);
    off();
    bus.emit({ type: 'network.online' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('emitting with no handlers is a no-op', () => {
    expect(() => createEventBus<DomainEvent>().emit({ type: 'profile.updated' })).not.toThrow();
  });
});
