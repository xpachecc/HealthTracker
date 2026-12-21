// Spec 005 D1: suggestions recompute on observedAt and selection changes; the linking-window setting applies at once
// (AC2, AC3, AC39 hook part).
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ServicesProvider } from '../../../app/providers';
import type { MealType } from '../../../domain/schemas/meal';
import { buildMealItem } from '../../../test/factories/meal';
import { FixedClock } from '../../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { useMealSuggestions } from './useMealSuggestions';

let test: TestServices;
const wrapper = ({ children }: { children: ReactNode }) => (
  <ServicesProvider services={test}>{children}</ServicesProvider>
);
const ids: Record<string, string> = {};

beforeEach(async () => {
  test = await createTestServices({ clock: new FixedClock('2026-10-24T19:00:00.000Z', 'America/Chicago') });
  for (const [name, eatenAt, type] of [
    ['breakfast', '2026-10-24T13:30:00.000Z', 'breakfast'],
    ['drink', '2026-10-24T16:15:00.000Z', 'drink'],
    ['lunch', '2026-10-24T17:40:00.000Z', 'lunch'],
    ['old', '2026-10-23T12:00:00.000Z', 'dinner'],
  ] as [string, string, MealType][]) {
    const meal = await test.repos.meals.put({
      id: crypto.randomUUID(),
      eatenAt,
      mealType: type,
      items: [buildMealItem({ id: crypto.randomUUID() })],
    });
    ids[name] = meal.id;
  }
});

afterEach(async () => {
  await test.dispose();
});

const idsOf = (meals: { id: string }[] | undefined) => meals?.map((meal) => meal.id);

describe('useMealSuggestions', () => {
  it('lists the window newest first (incl. drinks) and recomputes when observedAt changes', async () => {
    const { result, rerender } = renderHook(({ at }) => useMealSuggestions(at, []), {
      wrapper,
      initialProps: { at: '2026-10-24T19:00:00.000Z' },
    });
    await waitFor(() => expect(idsOf(result.current?.suggestions)).toEqual([ids.lunch, ids.drink, ids.breakfast]));
    expect(result.current?.windowMinutes).toBe(360);

    rerender({ at: '2026-10-24T17:00:00.000Z' }); // 1 h 15 earlier → lunch is after observedAt
    await waitFor(() => expect(idsOf(result.current?.suggestions)).toEqual([ids.drink, ids.breakfast]));
  });

  it('keeps selected meals outside the window in selectedOutside (AC3)', async () => {
    const { result, rerender } = renderHook(({ at, selected }) => useMealSuggestions(at, selected), {
      wrapper,
      initialProps: { at: '2026-10-24T19:00:00.000Z', selected: [ids.lunch ?? ''] },
    });
    await waitFor(() => expect(idsOf(result.current?.selectedOutside)).toEqual([]));
    rerender({ at: '2026-10-24T17:00:00.000Z', selected: [ids.lunch ?? '', ids.old ?? ''] });
    await waitFor(() => expect(idsOf(result.current?.selectedOutside)).toEqual([ids.lunch, ids.old]));
  });

  it('a linking-window change applies immediately (AC39)', async () => {
    const { result } = renderHook(() => useMealSuggestions('2026-10-24T19:00:00.000Z', []), { wrapper });
    await waitFor(() => expect(result.current?.suggestions).toHaveLength(3));
    await test.services.settings.update({ reactionWindowMinutes: 240 });
    await waitFor(() => expect(idsOf(result.current?.suggestions)).toEqual([ids.lunch, ids.drink]));
    expect(result.current?.windowMinutes).toBe(240);
  });
});
