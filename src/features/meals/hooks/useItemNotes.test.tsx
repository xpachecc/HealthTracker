// Spec 004 useItemNotes: preview equals the rules run on save (AC16, AC19–AC22), live with stage and profile.
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ServicesProvider } from '../../../app/providers';
import { SEED_FOODS } from '../../../domain/reference/seed-foods';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { useItemNotes } from './useItemNotes';
import type { MealFormItem } from './useMealDraft';

let test: TestServices;
const wrapper = ({ children }: { children: ReactNode }) => (
  <ServicesProvider services={test}>{children}</ServicesProvider>
);
const NOW = '2026-10-24T13:05:00.000Z';

beforeEach(async () => {
  test = await createTestServices();
  await test.services.foodSeeds.ensureSeeds();
});

afterEach(async () => {
  await test.dispose();
});

const seedItem = (key: string, extra: Partial<MealFormItem> = {}): MealFormItem => {
  const s = SEED_FOODS.find((r) => r.seedKey === key);
  if (!s) throw new Error(key);
  return {
    id: crypto.randomUUID(),
    foodId: s.id,
    foodName: s.name,
    preparation: s.defaultPreparation,
    quantity: 1,
    unit: s.defaultUnit,
    isFluid: s.isFluidDefault,
    ...extra,
  };
};

describe('useItemNotes', () => {
  it('AC21 → AC16: no stage → none; setting Full liquid shows the not-typical note live', async () => {
    const items = [seedItem('apple_raw')];
    const { result } = renderHook(() => useItemNotes({ eatenAt: NOW, items }), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.notes[0]).toMatchObject({ itemId: items[0]?.id, stageOutcome: 'none', notes: [] });
    await act(() => test.services.dietStages.setInitialStage('full_liquid', '2026-10-20'));
    await waitFor(() => expect(result.current.notes[0]?.stageOutcome).toBe('not_typical'));
    expect(result.current.notes[0]?.notes[0]?.message).toBe(
      'Not typical for the Full liquid stage. Apple, raw with skin is usually introduced at Regular.',
    );
  });

  it('an item without a preparation yet still gets its note (checked without modifier)', async () => {
    await test.services.dietStages.setInitialStage('npo', '2026-10-20');
    const { result } = renderHook(
      () => useItemNotes({ eatenAt: NOW, items: [seedItem('water', { preparation: undefined })] }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.notes[0]?.notes[0]?.ruleId).toBe('stage.npo_any_intake'));
  });

  it('AC22: constraint note from the live profile; AC15: a new brand uses the unbranded template stage', async () => {
    await test.services.dietStages.setInitialStage('clear_liquid', '2026-10-20');
    await test.services.profile.update({ allergies: [], intolerances: ['lactose'], preferences: [] });
    const items = [
      seedItem('milk', { brand: 'Horizon' }),
      { ...seedItem('milk'), foodId: undefined, foodName: 'custard' },
    ];
    const { result } = renderHook(() => useItemNotes({ eatenAt: NOW, items }), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.notes[0]?.notes.map((n) => n.ruleId)).toEqual([
      'stage.earliest_after_current',
      'constraint.match',
    ]);
    expect(result.current.notes[1]).toMatchObject({ stageOutcome: 'unknown', notes: [] });
  });
});
