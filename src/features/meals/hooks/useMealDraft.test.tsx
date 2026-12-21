// Spec 004 AC44 (hook part): the meal form state is written to and restored from the per-form draft key.
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ServicesProvider } from '../../../app/providers';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { NEW_MEAL_DRAFT_ID, editMealDraftId, useMealDraft, type MealFormState } from './useMealDraft';

let test: TestServices;
const wrapper = ({ children }: { children: ReactNode }) => (
  <ServicesProvider services={test}>{children}</ServicesProvider>
);

beforeEach(async () => {
  test = await createTestServices();
});

afterEach(async () => {
  vi.useRealTimers();
  await test.dispose();
});

const state: MealFormState = {
  eatenAt: '2026-10-24T17:38:00.000Z',
  mealType: 'lunch',
  mealTypeTouched: false,
  drinkMode: false,
  items: [
    { id: crypto.randomUUID(), foodName: 'Rice', preparation: 'boiled', quantity: 0.5, unit: 'cup', isFluid: false },
  ],
};

describe('useMealDraft', () => {
  it('writes the new-meal draft under form:meal-new and restores it on the next open', async () => {
    const first = renderHook(() => useMealDraft(), { wrapper });
    await waitFor(() => expect(first.result.current.loaded).toBe(true));
    act(() => first.result.current.save(state));
    first.unmount(); // flushes the pending write
    await waitFor(async () => expect((await test.db.drafts.get(NEW_MEAL_DRAFT_ID))?.data).toEqual(state));

    const second = renderHook(() => useMealDraft(), { wrapper });
    await waitFor(() => expect(second.result.current.draft).toEqual(state));
    expect(second.result.current.updatedAt).toBe('2026-10-24T13:05:00.000Z');
  });

  it('uses form:meal-edit:<id> for edits', async () => {
    const id = crypto.randomUUID();
    await test.repos.drafts.put(editMealDraftId(id), state);
    const { result } = renderHook(() => useMealDraft(id), { wrapper });
    await waitFor(() => expect(result.current.draft).toEqual(state));
    expect(editMealDraftId(id)).toBe(`form:meal-edit:${id}`);
  });
});
