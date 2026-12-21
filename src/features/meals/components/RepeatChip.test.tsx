// Spec 004 D6: Quick-add Repeat chip (AC3), `?repeat=` prefill (§B12), Drink tile → `?type=drink` (AC9), registry
// contributions.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { ServicesProvider } from '../../../app/providers';
import { createRoutes } from '../../../app/router';
import { BottomNavContainer } from '../../../app/shell/BottomNavContainer';
import { LiveRegionProvider } from '../../../ui/LiveRegion';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { moduleDefinitions } from '../../../app/modules';
import { SEED_FOODS } from '../../../domain/reference/seed-foods';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { FixedClock } from '../../../test/utils/FixedClock';
import { renderApp } from '../../../test/utils/renderApp';

let test: TestServices;
const NOW = '2026-10-24T17:40:00.000Z'; // Sat 12:40 PM Chicago → lunch

beforeEach(async () => {
  test = await createTestServices({ clock: new FixedClock(NOW, 'America/Chicago') });
  await test.services.profile.completeOnboarding();
  await test.services.foodSeeds.ensureSeeds();
});

afterEach(async () => {
  cleanup();
  await test.modules.refresh();
  await test.dispose();
});

const seed = (key: string) => {
  const row = SEED_FOODS.find((r) => r.seedKey === key);
  if (!row) throw new Error(key);
  return row;
};

async function yesterdaysLunch() {
  const { meal } = await test.services.meals.logMeal({
    eatenAt: '2026-10-23T17:30:00.000Z',
    mealType: 'lunch',
    notes: 'left half',
    items: [
      {
        foodId: seed('broth_chicken').id,
        foodName: 'Chicken broth, clear',
        preparation: 'boiled',
        quantity: 1,
        unit: 'cup',
        isFluid: true,
      },
      {
        foodId: seed('rice_white').id,
        foodName: 'White rice',
        preparation: 'boiled',
        quantity: 0.5,
        unit: 'cup',
        percentEaten: 50,
        isFluid: false,
      },
    ],
  });
  return meal;
}

/** The real route table with the real bottom nav (renderApp uses a placeholder nav). */
function renderWithNav(path: string) {
  const modules = test.modules.all().filter((module) => module.releaseFlag === undefined);
  const router = createMemoryRouter(createRoutes({ modules, nav: <BottomNavContainer /> }), { initialEntries: [path] });
  render(
    <ServicesProvider services={test}>
      <LiveRegionProvider>
        <RouterProvider router={router} />
      </LiveRegionProvider>
    </ServicesProvider>,
  );
  return { router };
}

async function openSheet() {
  const view = renderWithNav('/today');
  await userEvent.click(await screen.findByRole('button', { name: 'Add' }));
  return { view, sheet: await screen.findByRole('dialog', { name: 'Add' }) };
}

describe('Repeat chip (AC3)', () => {
  it('is hidden without a live lunch yesterday', async () => {
    await test.services.meals.logMeal({
      eatenAt: '2026-10-23T13:00:00.000Z',
      mealType: 'breakfast',
      items: [{ foodName: 'Toast', preparation: 'baked', quantity: 1, unit: 'piece', isFluid: false }],
    });
    const { sheet } = await openSheet();
    expect(within(sheet).getByRole('button', { name: 'Meal' })).toBeInTheDocument();
    expect(within(sheet).queryByRole('button', { name: /Repeat/ })).not.toBeInTheDocument();
  });

  it('chip → Save = 3 taps: a new lunch with copied items (new ids), eatenAt now, banner, focus on Save', async () => {
    const source = await yesterdaysLunch();
    const { view, sheet } = await openSheet();
    await userEvent.click(await within(sheet).findByRole('button', { name: "Repeat yesterday's lunch" }));
    await waitFor(() => expect(view.router.state.location.search).toBe(`?repeat=${source.id}`));
    expect(await screen.findByText("Copied from yesterday's lunch. Adjust if needed.")).toBeInTheDocument();
    const save = screen.getByRole('button', { name: 'Save meal (2 items)' });
    await waitFor(() => expect(save).toHaveFocus());
    await userEvent.click(save);
    await waitFor(async () => expect(await test.db.meals.count()).toBe(2));
    const created = (await test.db.meals.toArray()).find((m) => m.id !== source.id);
    expect(created).toMatchObject({ mealType: 'lunch', eatenAt: NOW, localDate: '2026-10-24' });
    expect(created).not.toHaveProperty('notes');
    expect(created?.items.map((i) => i.id)).not.toEqual(source.items.map((i) => i.id));
    const withoutId = (items: { id: string }[] = []) => items.map((item) => ({ ...item, id: undefined }));
    expect(withoutId(created?.items)).toEqual(withoutId(source.items));
  });

  it('a deleted repeat source opens an empty form without an error', async () => {
    const source = await yesterdaysLunch();
    await test.services.meals.deleteMeal(source.id);
    renderApp(test, `/log/meal/new?repeat=${source.id}`, [], { liveRegion: true });
    expect(await screen.findByRole('heading', { level: 1, name: 'Log meal' })).toBeInTheDocument();
    expect(screen.getByText('Add at least one food')).toBeInTheDocument();
    expect(screen.queryByText(/Copied from/)).not.toBeInTheDocument();
  });

  it('an unknown repeat id opens an empty form too', async () => {
    renderApp(test, `/log/meal/new?repeat=${crypto.randomUUID()}`, [], { liveRegion: true });
    expect(await screen.findByText('Add at least one food')).toBeInTheDocument();
  });

  it('notes run for the new time (stage now), not the source time', async () => {
    const source = await yesterdaysLunch();
    await test.services.dietStages.setInitialStage('clear_liquid', '2026-10-24');
    renderApp(test, `/log/meal/new?repeat=${source.id}`, [], { liveRegion: true });
    expect(
      await screen.findByText(
        /Not typical for the Clear liquid stage\. White rice is usually introduced at Soft foods\./,
      ),
    ).toBeInTheDocument();
  });
});

describe('tiles', () => {
  it('Drink tile opens the form in drink mode', async () => {
    const { view, sheet } = await openSheet();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Drink' }));
    await waitFor(() => expect(view.router.state.location.search).toBe('?type=drink'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Log drink' })).toBeInTheDocument();
  });

  it('registry: the meals module contributes the routes, Meal/Drink tiles, the Repeat row and exportTables', () => {
    const meals = moduleDefinitions.find((m) => m.id === 'meals');
    expect(meals?.routes?.map((r) => r.path)).toEqual(
      expect.arrayContaining(['/log/meal/new', '/log/meal/:mealId/edit']),
    );
    expect(meals?.addSheetTiles?.map((t) => [t.id, t.order])).toEqual([
      ['meal', 1],
      ['drink', 2],
    ]);
    expect(meals?.addSheetRepeat?.map((r) => r.id)).toEqual(['repeat-meal']);
    expect(meals?.exportTables).toEqual(['foods', 'meals']);
  });
});
