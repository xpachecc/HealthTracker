// Spec 005 D1: the reaction form state round-trips through its draft key (G-AC6 hook part).
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ServicesProvider } from '../../../app/providers';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import {
  NEW_REACTION_DRAFT_ID,
  editReactionDraftId,
  useReactionDraft,
  type ReactionFormState,
} from './useReactionDraft';

let test: TestServices;
const wrapper = ({ children }: { children: ReactNode }) => (
  <ServicesProvider services={test}>{children}</ServicesProvider>
);

beforeEach(async () => {
  test = await createTestServices();
});

afterEach(async () => {
  await test.dispose();
});

const state: ReactionFormState = {
  observedAt: '2026-10-24T13:00:00.000Z',
  mealIds: ['c4b3a291-8f7e-4d6c-9b5a-4e3d2c1b0a99'],
  notFoodRelated: false,
  symptoms: [{ code: 'lower_gi.bloating' }, { newCustom: { name: 'Gurgling', group: 'lower_gi' } }],
  severity: 4,
  perSymptomSeverity: false,
  vomitCount: 1,
  duration: { bucket: 'from_30_to_60' },
  notes: 'after a walk',
};

describe('useReactionDraft', () => {
  it('writes form:reaction-new and restores it on the next open', async () => {
    const first = renderHook(() => useReactionDraft(), { wrapper });
    await waitFor(() => expect(first.result.current.loaded).toBe(true));
    act(() => first.result.current.save(state));
    first.unmount();
    await waitFor(async () => expect((await test.db.drafts.get(NEW_REACTION_DRAFT_ID))?.data).toEqual(state));

    const second = renderHook(() => useReactionDraft(), { wrapper });
    await waitFor(() => expect(second.result.current.draft).toEqual(state));
  });

  it('uses form:reaction-edit:<id> for edits', async () => {
    const id = crypto.randomUUID();
    await test.repos.drafts.put(editReactionDraftId(id), state);
    const { result } = renderHook(() => useReactionDraft(id), { wrapper });
    await waitFor(() => expect(result.current.draft).toEqual(state));
    expect(editReactionDraftId(id)).toBe(`form:reaction-edit:${id}`);
  });
});
