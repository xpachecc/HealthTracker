// Spec 004 D7: Today tiles (AC41, AC42), live updates (AC43), timeline rows, Log again (AC4), delete + Undo (AC26),
// meal detail (stage at eatenAt, deleted food), edit route ("Save changes", AC25).
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SEED_FOODS } from '../../../domain/reference/seed-foods';
import type { MealDraftItem } from '../../../application/meals/meal-service';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { FixedClock } from '../../../test/utils/FixedClock';
import { renderApp } from '../../../test/utils/renderApp';

let test: TestServices;
const NOW = '2026-10-24T17:40:00.000Z'; // 12:40 PM Chicago

beforeEach(async () => {
  test = await createTestServices({ clock: new FixedClock(NOW, 'America/Chicago') });
  await test.services.profile.completeOnboarding();
  await test.services.foodSeeds.ensureSeeds();
  await test.services.settings.update({ units: { weight: 'lb', temperature: 'f', fluid: 'ml', distance: 'mi' } });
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
const item = (key: string, extra: Partial<MealDraftItem> = {}): MealDraftItem => {
  const f = seed(key);
  return {
    foodId: f.id,
    foodName: f.name,
    preparation: f.defaultPreparation ?? 'as_is',
    quantity: f.defaultQuantity,
    unit: f.defaultUnit,
    isFluid: f.isFluidDefault,
    ...extra,
  };
};
const log = (eatenAt: string, mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'drink', items: MealDraftItem[]) =>
  test.services.meals.logMeal({ eatenAt, mealType, items });

async function openToday() {
  const view = renderApp(test, '/today', [], { liveRegion: true });
  await screen.findByRole('heading', { level: 1, name: 'Today' });
  return view;
}

describe('tally tiles (AC41, AC42)', () => {
  it('AC41: Breakfast, Snack, Lunch + two Drinks → 3 meals; fluids sum with "from N drinks"', async () => {
    await log('2026-10-24T13:00:00.000Z', 'breakfast', [item('rice_white')]);
    await log('2026-10-24T15:00:00.000Z', 'snack', [item('banana')]);
    await log('2026-10-24T17:00:00.000Z', 'lunch', [item('broth_chicken')]); // 240 ml
    await log('2026-10-24T14:00:00.000Z', 'drink', [item('water', { percentEaten: 50 })]); // 118 ml
    await log('2026-10-24T16:00:00.000Z', 'drink', [item('ice_pop')]); // not counted
    await openToday();
    const meals = await screen.findByRole('group', { name: 'Meals today' });
    expect(within(meals).getByText('3')).toBeInTheDocument();
    const fluids = screen.getByRole('button', { name: /Fluids/ });
    expect(fluids).toHaveTextContent('360 ml'); // 358.3 → nearest 10
    expect(fluids).toHaveTextContent('from 2 drinks');
  });

  it('AC42: the Fluids list marks an ice pop without ml per unit "not counted toward fluids"', async () => {
    await log('2026-10-24T14:00:00.000Z', 'drink', [item('water', { percentEaten: 50 }), item('ice_pop')]);
    await openToday();
    await userEvent.click(await screen.findByRole('button', { name: /Fluids/ }));
    const sheet = await screen.findByRole('dialog', { name: "Today's fluids" });
    expect(within(sheet).getByText('Ice pop · 1 piece').parentElement).toHaveTextContent('not counted toward fluids');
    expect(within(sheet).getByText('Water · 8 fl oz').parentElement).toHaveTextContent('120 ml');
  });

  it('AC43: tiles follow edits and deletes live', async () => {
    const { meal } = await log('2026-10-24T14:00:00.000Z', 'drink', [item('broth_chicken')]);
    await openToday();
    const fluids = await screen.findByRole('button', { name: /Fluids/ });
    await waitFor(() => expect(fluids).toHaveTextContent('240 ml'));
    await test.services.meals.updateMeal(meal.id, {
      eatenAt: meal.eatenAt,
      mealType: 'drink',
      items: meal.items.map((i) => ({ ...i, quantity: 2 })),
    });
    await waitFor(() => expect(fluids).toHaveTextContent('480 ml'));
    await test.services.meals.deleteMeal(meal.id);
    await waitFor(() => expect(fluids).toHaveTextContent('0 ml'));
  });
});

describe('timeline', () => {
  it('rows are newest first with time, type, items and "ⓘ 1 note"', async () => {
    await test.services.dietStages.setInitialStage('full_liquid', '2026-10-20');
    await log('2026-10-24T13:30:00.000Z', 'breakfast', [item('milk')]);
    await log('2026-10-24T17:00:00.000Z', 'lunch', [item('apple_raw')]);
    await openToday();
    const timeline = await screen.findByRole('region', { name: 'Today' });
    await within(timeline).findByText('ⓘ 1 note');
    const cards = within(timeline).getAllByRole('link');
    expect(cards.map((c) => c.textContent)).toEqual([
      '12:00 PM · LunchApple, raw with skin 1 pieceⓘ 1 note',
      '8:30 AM · BreakfastMilk 1 cup',
    ]);
  });

  it('empty day shows the calm empty line', async () => {
    await openToday();
    expect(await screen.findByText("Nothing logged yet today. Tap + when you're ready.")).toBeInTheDocument();
  });

  it('AC26: ⋯ → Delete removes the meal and its note; Undo restores both', async () => {
    await test.services.dietStages.setInitialStage('full_liquid', '2026-10-20');
    const { meal, alerts } = await log('2026-10-24T17:00:00.000Z', 'lunch', [item('apple_raw')]);
    await openToday();
    await userEvent.click(await screen.findByRole('button', { name: 'Actions for lunch' }));
    await userEvent.click(
      within(await screen.findByRole('dialog', { name: 'Lunch' })).getByRole('button', { name: 'Delete' }),
    );
    expect(await screen.findByText('Lunch deleted.')).toBeInTheDocument();
    await waitFor(async () => expect((await test.db.meals.get(meal.id))?.deletedAt).toBeDefined());
    expect((await test.db.alerts.get(alerts[0]?.id ?? ''))?.deletedAt).toBeDefined();
    expect(await screen.findByText("Nothing logged yet today. Tap + when you're ready.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect((await test.db.meals.get(meal.id))?.deletedAt).toBeUndefined());
    expect((await test.db.alerts.get(alerts[0]?.id ?? ''))?.deletedAt).toBeUndefined();
    expect(await screen.findByText('Apple, raw with skin 1 piece')).toBeInTheDocument();
  });

  it('AC4: ⋯ → Log again → Save logs a copy now (3 taps)', async () => {
    const { meal } = await log('2026-10-24T13:00:00.000Z', 'breakfast', [item('rice_white')]);
    const { router } = await openToday();
    await userEvent.click(await screen.findByRole('button', { name: 'Actions for breakfast' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Log again' }));
    await waitFor(() => expect(router.state.location.search).toBe(`?repeat=${meal.id}`));
    expect(await screen.findByText("Copied from today's breakfast. Adjust if needed.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save meal (1 item)' }));
    await waitFor(async () => expect(await test.db.meals.count()).toBe(2));
    const copy = (await test.db.meals.toArray()).find((m) => m.id !== meal.id);
    expect(copy).toMatchObject({ mealType: 'breakfast', eatenAt: NOW });
  });
});

describe('meal detail and edit', () => {
  it('shows the stage at eatenAt, items, saved notes, and "This food was deleted"', async () => {
    await test.services.dietStages.setInitialStage('full_liquid', '2026-10-20');
    await test.services.dietStages.changeStage('soft', '2026-10-24');
    const { meal } = await log('2026-10-21T17:40:00.000Z', 'lunch', [
      item('apple_raw', { percentEaten: 50 }),
      { foodName: 'Custard', preparation: 'baked', quantity: 1, unit: 'cup', isFluid: false },
    ]);
    const custard = await test.repos.foods.findLiveByKey('custard', '');
    // A deleted food can still be referenced by history (e.g. after an import); the item keeps its snapshot.
    await test.repos.foods.softDelete(custard?.id ?? '');

    renderApp(test, `/log/meal/${meal.id}`, [], { liveRegion: true });
    expect(await screen.findByRole('heading', { level: 1, name: 'Lunch' })).toBeInTheDocument();
    expect(screen.getByText(/Wed, Oct 21 · 12:40 PM · ③ Full liquid/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Apple, raw with skin' })).toHaveAttribute(
      'href',
      `/progress/foods/${seed('apple_raw').id}`,
    );
    expect(screen.getByText('Raw · 1 piece · ½ eaten')).toBeInTheDocument();
    expect(
      screen.getByText('Not typical for the Full liquid stage. Apple, raw with skin is usually introduced at Regular.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Custard' }).parentElement).toHaveTextContent('This food was deleted');
  });

  it('004-E7: opening the meal detail marks its notes read (UX F4)', async () => {
    await test.services.dietStages.setInitialStage('full_liquid', '2026-10-20');
    const { meal, alerts } = await log('2026-10-24T17:00:00.000Z', 'lunch', [item('apple_raw')]);
    expect(alerts[0]?.status).toBe('unread');
    renderApp(test, `/log/meal/${meal.id}`, [], { liveRegion: true });
    expect(await screen.findByRole('heading', { level: 1, name: 'Lunch' })).toBeInTheDocument();
    await waitFor(async () => expect((await test.repos.alerts.get(alerts[0]?.id ?? ''))?.status).toBe('read'));
    expect((await test.repos.alerts.get(alerts[0]?.id ?? ''))?.readAt).toBe(NOW);
  });

  it('review B-1: after renaming the food, editing the old meal keeps its food link (no duplicate food)', async () => {
    const { meal } = await log('2026-10-24T17:00:00.000Z', 'lunch', [item('milk')]);
    await test.services.foods.update(seed('milk').id, { name: 'Whole milk' });
    const { router } = renderApp(test, `/log/meal/${meal.id}/edit`, [], { liveRegion: true });
    await screen.findByRole('heading', { level: 1, name: 'Edit lunch' });
    await userEvent.type(screen.getByLabelText('Notes (optional)'), 'cold');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/today'));
    expect((await test.db.meals.get(meal.id))?.items[0]?.foodId).toBe(seed('milk').id);
    expect(await test.repos.foods.findLiveByKey('milk', '')).toBeUndefined();
  });

  it('review B-1: Log again of a pre-rename meal links the renamed food', async () => {
    const { meal } = await log('2026-10-24T13:00:00.000Z', 'breakfast', [item('milk')]);
    await test.services.foods.update(seed('milk').id, { name: 'Whole milk' });
    const { router } = renderApp(test, `/log/meal/new?repeat=${meal.id}`, [], { liveRegion: true });
    await userEvent.click(await screen.findByRole('button', { name: 'Save meal (1 item)' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/today'));
    const copy = (await test.db.meals.toArray()).find((m) => m.id !== meal.id);
    expect(copy?.items[0]?.foodId).toBe(seed('milk').id);
    expect(await test.repos.foods.findLiveByKey('milk', '')).toBeUndefined();
  });

  it('edit route: title "Edit lunch", "Save changes" saves via updateMeal and keeps the meal id', async () => {
    const { meal } = await log('2026-10-24T17:00:00.000Z', 'lunch', [item('rice_white')]);
    const { router } = renderApp(test, `/log/meal/${meal.id}/edit`, [], { liveRegion: true });
    expect(await screen.findByRole('heading', { level: 1, name: 'Edit lunch' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove White rice' }));
    await userEvent.click(
      within(await screen.findByRole('region', { name: 'Recent' })).getByRole('button', { name: 'White rice' }),
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/today'));
    expect(await test.db.meals.count()).toBe(1);
    expect((await test.db.meals.get(meal.id))?.updatedAt).toBe(NOW);
  });
});
