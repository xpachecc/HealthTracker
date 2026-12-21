import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ServicesProvider } from '../../app/providers';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import { useDraft } from './useDraft';

const FORM = 'form:meal-new';
let test: TestServices;

const wrapper = ({ children }: { children: ReactNode }) => <ServicesProvider services={test}>{children}</ServicesProvider>;

beforeEach(async () => {
  test = await createTestServices();
});

afterEach(async () => {
  vi.useRealTimers();
  await test.dispose();
});

describe('useDraft (AC35)', () => {
  it('writes {key, formId, data, updatedAt} within 600 ms of a change (500 ms debounce)', async () => {
    const { result } = renderHook(() => useDraft<{ food: string }>(FORM), { wrapper });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    act(() => result.current.save({ food: 'to' }));
    await act(() => vi.advanceTimersByTimeAsync(200));
    act(() => result.current.save({ food: 'toast' }));
    await act(() => vi.advanceTimersByTimeAsync(499));
    expect(await test.db.drafts.get(FORM)).toBeUndefined();

    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(await test.db.drafts.get(FORM)).toEqual({
      key: FORM,
      formId: FORM,
      data: { food: 'toast' },
      updatedAt: '2026-10-24T13:05:00.000Z',
    });
  });

  it('discard() deletes the row and cancels a pending write', async () => {
    await test.repos.drafts.put(FORM, { food: 'old' });
    const { result } = renderHook(() => useDraft(FORM), { wrapper });
    await waitFor(() => expect(result.current.draft).toEqual({ food: 'old' }));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    act(() => result.current.save({ food: 'new' }));
    await act(() => result.current.discard());
    await act(() => vi.advanceTimersByTimeAsync(1000));

    expect(await test.db.drafts.get(FORM)).toBeUndefined();
    expect(result.current.draft).toBeUndefined();
  });

  it('writes a pending change on unmount instead of dropping it', async () => {
    const { result, unmount } = renderHook(() => useDraft(FORM), { wrapper });
    act(() => result.current.save({ food: 'soup' }));
    unmount();
    await waitFor(async () => expect((await test.db.drafts.get(FORM))?.data).toEqual({ food: 'soup' }));
  });

  it('is not change-logged', async () => {
    const before = await test.db.changes.count();
    const { result, unmount } = renderHook(() => useDraft(FORM), { wrapper });
    act(() => result.current.save({ food: 'x' }));
    unmount();
    await waitFor(async () => expect(await test.db.drafts.get(FORM)).toBeDefined());
    expect(await test.db.changes.count()).toBe(before);
  });
});

describe('useDraft (AC36)', () => {
  it('returns the existing draft and its updatedAt when the form opens', async () => {
    await test.repos.drafts.put(FORM, { food: 'rice' });
    test.clock.advance(60_000);

    const { result } = renderHook(() => useDraft<{ food: string }>(FORM), { wrapper });

    expect(result.current.loaded).toBe(false);
    await waitFor(() => expect(result.current.draft).toEqual({ food: 'rice' }));
    expect(result.current.updatedAt).toBe('2026-10-24T13:05:00.000Z');
    expect(result.current.loaded).toBe(true);
  });

  it('returns nothing when there is no draft', async () => {
    const { result } = renderHook(() => useDraft('form:other'), { wrapper });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(result.current.draft).toBeUndefined();
    expect(result.current.updatedAt).toBeUndefined();
    expect(result.current.loaded).toBe(true);
  });

  it('never purges drafts by age', async () => {
    await test.repos.drafts.put(FORM, { food: 'rice' });
    test.clock.advance(365 * 24 * 60 * 60 * 1000);
    const { result } = renderHook(() => useDraft(FORM), { wrapper });
    await waitFor(() => expect(result.current.draft).toEqual({ food: 'rice' }));
  });
});
