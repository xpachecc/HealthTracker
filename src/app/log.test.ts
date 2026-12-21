import { describe, expect, it, vi } from 'vitest';
import { createDevLogger, isSafeLogEntry } from './log';

describe('dev logger', () => {
  it('accepts {event} and {event, ids} with string ids', () => {
    expect(isSafeLogEntry({ event: 'app_started' })).toBe(true);
    expect(isSafeLogEntry({ event: 'event_handler_failed', ids: { eventType: 'meal.saved' } })).toBe(true);
  });

  it.each([
    ['payload key', { event: 'meal_saved', foodName: 'Toast' }],
    ['data key', { event: 'x', data: { severity: 7 } }],
    ['non-string id', { event: 'x', ids: { severity: 7 } }],
    ['array ids', { event: 'x', ids: ['a'] }],
    ['missing event', { ids: { id: 'a' } }],
    ['string', 'meal saved: toast'],
    ['null', null],
  ])('rejects %s', (_name, entry) => {
    const write = vi.fn();
    const log = createDevLogger({ enabled: true, write });
    expect(log(entry)).toBe(false);
    expect(write).not.toHaveBeenCalled();
  });

  it('writes accepted entries only when enabled', () => {
    const write = vi.fn();
    expect(createDevLogger({ enabled: true, write })({ event: 'app_started', ids: { trigger: 'boot' } })).toBe(true);
    expect(write).toHaveBeenCalledWith({ event: 'app_started', ids: { trigger: 'boot' } });

    const silent = vi.fn();
    expect(createDevLogger({ enabled: false, write: silent })({ event: 'app_started' })).toBe(true);
    expect(silent).not.toHaveBeenCalled();
  });
});
