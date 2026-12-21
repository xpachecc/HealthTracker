// Spec 004 §B6 search ranking, AC7 / T8 RTL part (exact name hides "+ Add"), perf < 30 ms on 600 foods.
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ServicesProvider } from '../../../app/providers';
import { normalizeName } from '../../../domain/foods/normalize';
import type { Food } from '../../../domain/schemas/food';
import { buildFood } from '../../../test/factories/food';
import { generateFoods } from '../../../test/generators/meal-dataset';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { searchFoods, useFoodSearch } from './useFoodSearch';

let n = 0;
const food = (name: string, extra: Partial<Food> = {}) =>
  buildFood({
    id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    name,
    nameKey: normalizeName(name),
    tags: [],
    ...extra,
  });

describe('searchFoods (pure)', () => {
  const foods = [
    food('Rice pudding', { useCount: 1 }),
    food('White rice', { useCount: 9 }),
    food('Rice, brown', { useCount: 2, lastUsedAt: '2026-10-20T00:00:00.000Z' }),
    food('Rice cake', { useCount: 2, lastUsedAt: '2026-10-22T00:00:00.000Z' }),
    food('Crème brûlée'),
    food('Apricot'),
  ];

  it('prefix before word-prefix, then useCount desc, then lastUsedAt desc', () => {
    expect(searchFoods(foods, 'ric').results.map((f) => f.name)).toEqual([
      'Rice cake',
      'Rice, brown',
      'Rice pudding',
      'White rice',
    ]);
  });

  it('is diacritic- and case-insensitive and matches inner words', () => {
    expect(searchFoods(foods, 'CREME').results.map((f) => f.name)).toEqual(['Crème brûlée']);
    expect(searchFoods(foods, 'brul').results.map((f) => f.name)).toEqual(['Crème brûlée']);
    expect(searchFoods(foods, 'white ri').results.map((f) => f.name)).toEqual(['White rice']);
    expect(searchFoods(foods, 'ice').results).toEqual([]);
  });

  it('empty text → no results and no add row', () => {
    expect(searchFoods(foods, '  ')).toEqual({ results: [], showAddRow: false });
  });

  it('AC7: an exact unbranded nameKey match hides the add row; a branded match or a prefix does not', () => {
    const broth = [food('Chicken broth, clear'), food('Beef broth, clear', { brand: 'Swanson' })];
    expect(searchFoods(broth, 'Chicken Broth, clear')).toMatchObject({ showAddRow: false });
    expect(searchFoods(broth, 'Chicken Broth, clear').results.map((f) => f.name)).toEqual(['Chicken broth, clear']);
    expect(searchFoods(broth, 'beef broth clear').showAddRow).toBe(true);
    expect(searchFoods(broth, 'chicken').showAddRow).toBe(true);
    expect(searchFoods(broth, 'custard')).toEqual({ results: [], showAddRow: true });
  });

  it('returns at most 30 rows', () => {
    const many = Array.from({ length: 50 }, (_, i) => food(`Soup ${i}`));
    expect(searchFoods(many, 'soup').results).toHaveLength(30);
  });

  it('perf: < 30 ms per keystroke on 600 foods', () => {
    const catalog = generateFoods(600, '2026-01-01T00:00:00.000Z');
    searchFoods(catalog, 's'); // warm-up
    for (const text of ['s', 'sy', 'syn', 'synt', 'synthetic f', 'synthetic food 4', 'ch', 'chicken', 'zzz']) {
      const start = performance.now();
      searchFoods(catalog, text);
      expect(performance.now() - start, text).toBeLessThan(30 * (process.env.CI ? 3 : 1));
    }
  });
});

describe('useFoodSearch', () => {
  let test: TestServices;
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ServicesProvider services={test}>{children}</ServicesProvider>
  );

  beforeEach(async () => {
    test = await createTestServices();
    await test.services.foodSeeds.ensureSeeds();
  });

  afterEach(async () => {
    await test.dispose();
  });

  it('searches live, non-hidden foods and updates live', async () => {
    const { result } = renderHook(() => useFoodSearch('milk'), { wrapper });
    await waitFor(() => expect(result.current.results.map((f) => f.name)).toEqual(['Milk', 'Milkshake']));
    expect(result.current.showAddRow).toBe(false);
    const milk = result.current.results[0];
    if (!milk) throw new Error('no milk');
    await test.services.foods.hide(milk.id);
    await waitFor(() => expect(result.current.results.map((f) => f.name)).toEqual(['Milkshake']));
    expect(result.current.showAddRow).toBe(true);
  });

  it('never writes the search text to the URL, history or title', async () => {
    const before = { href: window.location.href, state: window.history.state as unknown, title: document.title };
    const { result } = renderHook(() => useFoodSearch('secret pudding'), { wrapper });
    await waitFor(() => expect(result.current.showAddRow).toBe(true));
    expect({ href: window.location.href, state: window.history.state as unknown, title: document.title }).toEqual(
      before,
    );
  });
});
