// Spec 004 AC9, AC28, AC29 (hook part).
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ServicesProvider } from '../../../app/providers';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { useRecentFoods } from './useRecentFoods';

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

async function useFoods(count: number, fluidEvery = 0) {
  for (let i = 1; i <= count; i++) {
    test.clock.advance(60_000);
    await test.services.meals.logMeal({
      eatenAt: test.clock.now().toISOString(),
      mealType: 'snack',
      items: [
        {
          foodName: `Food ${i}`,
          preparation: 'as_is',
          quantity: 1,
          unit: 'cup',
          isFluid: fluidEvery > 0 && i % fluidEvery === 0,
        },
      ],
    });
  }
}

describe('useRecentFoods', () => {
  it('AC28: 12 most recently used foods, newest first', async () => {
    await useFoods(15);
    const { result } = renderHook(() => useRecentFoods({ drinkMode: false }), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.recent.map((f) => f.name)).toEqual(Array.from({ length: 12 }, (_, i) => `Food ${15 - i}`));
  });

  it('AC9: drink mode keeps only isFluidDefault foods (still up to 12)', async () => {
    await useFoods(30, 2);
    const { result } = renderHook(() => useRecentFoods({ drinkMode: true }), { wrapper });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.recent.map((f) => f.name)).toEqual(
      [30, 28, 26, 24, 22, 20, 18, 16, 14, 12, 10, 8].map((i) => `Food ${i}`),
    );
  });

  it('AC29: favorites follow star / un-star live', async () => {
    await useFoods(2);
    const { result } = renderHook(() => useRecentFoods({ drinkMode: false }), { wrapper });
    await waitFor(() => expect(result.current.recent).toHaveLength(2));
    const id = result.current.recent[0]?.id ?? '';
    await act(() => test.services.foods.setFavorite(id, true));
    await waitFor(() => expect(result.current.favorites.map((f) => f.id)).toEqual([id]));
    await act(() => test.services.foods.setFavorite(id, false));
    await waitFor(() => expect(result.current.favorites).toEqual([]));
  });
});
