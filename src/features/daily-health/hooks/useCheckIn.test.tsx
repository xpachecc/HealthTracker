// Spec 006 D1: useCheckIn — 500 ms debounced patch, finish triggers (Done, unmount, hidden), T32 midnight crossing.
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ServicesProvider } from '../../../app/providers';
import type { DomainEvent } from '../../../application/events/domain-events';
import { FixedClock } from '../../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { useCheckIn } from './useCheckIn';

const NOW = '2026-10-25T01:30:00.000Z'; // 2026-10-24 20:30 Chicago
const D = '2026-10-24';
let test: TestServices;
let events: DomainEvent[];

const wrapper = ({ children }: { children: ReactNode }) => (
  <ServicesProvider services={test}>{children}</ServicesProvider>
);
const stored = () => test.repos.dailyHealth.getByLocalDate(D);

beforeEach(async () => {
  test = await createTestServices({ clock: new FixedClock(NOW, 'America/Chicago') });
  events = [];
  test.events.on('dailyHealth.saved', (e) => void events.push(e));
});

afterEach(async () => {
  vi.useRealTimers();
  // Restore the jsdom default (`visible`) so later tests are not affected by setVisibility.
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  await test.dispose();
});

async function mounted(options?: Parameters<typeof useCheckIn>[1]) {
  const hook = renderHook(() => useCheckIn(D, options), { wrapper });
  await waitFor(() => expect(hook.result.current.loaded).toBe(true));
  return hook;
}

function setVisibility(state: 'hidden' | 'visible') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('debounced autosave (AC3)', () => {
  it('shows a change at once and writes it 500 ms after the last change, as one patch', async () => {
    const { result } = await mounted();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    act(() => result.current.set({ overall: 6 }));
    expect(result.current.values.overall).toBe(6);
    await act(() => vi.advanceTimersByTimeAsync(300));
    act(() => result.current.set({ pain: 3 }));
    await act(() => vi.advanceTimersByTimeAsync(499));
    expect(await stored()).toBeUndefined();
    const before = await test.db.changes.count();
    await act(() => vi.advanceTimersByTimeAsync(10));
    await act(() => result.current.flush());
    expect(await stored()).toMatchObject({ overall: 6, pain: 3 });
    expect((await test.db.changes.count()) - before).toBe(1);
    expect(events).toEqual([]);
  });

  it('Clear (undefined) removes the field; bmCount 0 clears the stool type on screen and in storage', async () => {
    const { result } = await mounted();
    act(() => result.current.set({ bmCount: 2, bristolType: 4, overall: 5 }));
    await act(() => result.current.flush());
    act(() => result.current.set({ bmCount: 0, overall: undefined }));
    expect(result.current.values.bristolType).toBeUndefined();
    expect(result.current.values.overall).toBeUndefined();
    await act(() => result.current.flush());
    const row = await stored();
    expect(row?.bristolType).toBeUndefined();
    expect(row?.overall).toBeUndefined();
    await waitFor(() => expect(result.current.row?.bmCount).toBe(0));
  });

  it('reload keeps data: a new hook reads the stored values', async () => {
    const first = await mounted();
    act(() => first.result.current.set({ mood: 7 }));
    await act(() => first.result.current.flush());
    first.unmount();
    const second = await mounted();
    await waitFor(() => expect(second.result.current.values.mood).toBe(7));
  });
});

describe('finish triggers (AC27)', () => {
  it('Done flushes the pending change, evaluates red flags and passes the result to onFinish', async () => {
    const onFinish = vi.fn();
    const { result } = await mounted({ onFinish });
    act(() => result.current.set({ temperature: { value: 38.3, unit: 'c' } }));
    let outcome: Awaited<ReturnType<typeof result.current.finish>> | undefined;
    await act(async () => {
      outcome = await result.current.finish();
    });
    expect(outcome?.showNotice).toBe(true);
    expect(outcome?.redFlags.map((a) => a.dedupKey)).toEqual(['redflag.fever:2026-10-24']);
    expect(onFinish).toHaveBeenCalledWith(outcome);
    expect(events).toHaveLength(1);
  });

  it('route leave (unmount) after a change flushes and finishes', async () => {
    const onFinish = vi.fn();
    const { result, unmount } = await mounted({ onFinish });
    act(() => result.current.set({ pain: 9 }));
    unmount();
    await waitFor(() => expect(events).toHaveLength(1));
    expect(await stored()).toMatchObject({ pain: 9 });
    expect(onFinish).toHaveBeenCalledWith(expect.objectContaining({ showNotice: true }));
  });

  it('unmount without changes finishes nothing', async () => {
    const { unmount } = await mounted();
    unmount();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(events).toEqual([]);
  });

  it('app hidden after a change finishes once; visible again does nothing', async () => {
    const { result } = await mounted();
    act(() => result.current.set({ energy: 4 }));
    act(() => setVisibility('hidden'));
    await waitFor(() => expect(events).toHaveLength(1));
    act(() => setVisibility('visible'));
    act(() => setVisibility('hidden'));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(events).toHaveLength(1);
    expect(await stored()).toMatchObject({ energy: 4 });
  });

  it('Done then leave without further changes emits once', async () => {
    const { result, unmount } = await mounted();
    act(() => result.current.set({ overall: 5 }));
    await act(async () => {
      await result.current.finish();
    });
    unmount();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(events).toHaveLength(1);
  });
});

describe('T32 — midnight crossing keeps the route date (AC32)', () => {
  it('after midnight, changes still go to the route date', async () => {
    test.clock.set('2026-10-25T04:59:00.000Z'); // 23:59 Chicago, Oct 24
    const { result } = await mounted();
    act(() => result.current.set({ overall: 6 }));
    await act(() => result.current.flush());
    test.clock.set('2026-10-25T05:01:00.000Z'); // 00:01 Chicago, Oct 25
    act(() => result.current.set({ pain: 2 }));
    await act(async () => {
      await result.current.finish();
    });
    expect(await stored()).toMatchObject({ overall: 6, pain: 2 });
    expect(await test.repos.dailyHealth.getByLocalDate('2026-10-25')).toBeUndefined();
    expect(events).toEqual([expect.objectContaining({ localDate: D })]);
  });
});
