// Spec 016 FR-6 to FR-13: one day of the Journal, and adding to it (AC-6 to AC-11, AC-14).
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SEED_FOODS } from '../../domain/reference/seed-foods';
import type { MealType } from '../../domain/schemas/meal';
import { FixedClock } from '../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import { renderApp } from '../../test/utils/renderApp';

const NOW = '2026-10-24T17:40:00.000Z'; // Sat, 12:40 PM Chicago
const PAST = '2026-10-23';
let test: TestServices;
let user: ReturnType<typeof userEvent.setup>;

beforeEach(async () => {
  user = userEvent.setup();
  test = await createTestServices({ clock: new FixedClock(NOW, 'America/Chicago') });
  await test.services.profile.completeOnboarding();
  await test.services.foodSeeds.ensureSeeds();
});

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await test.dispose();
});

const rice = SEED_FOODS.find((food) => food.seedKey === 'rice_white')!;
const item = {
  foodId: rice.id,
  foodName: rice.name,
  preparation: 'as_is' as const,
  quantity: 1,
  unit: rice.defaultUnit,
  isFluid: false,
};
const log = async (eatenAt: string, mealType: MealType = 'lunch') =>
  (await test.services.meals.logMeal({ eatenAt, mealType, items: [item] })).meal;
const gas = (observedAt: string) =>
  test.services.reactions.logReaction({
    observedAt,
    mealIds: [],
    notFoodRelated: true,
    symptoms: [{ code: 'lower_gi.gas', severity: 3 }],
  });

const entries = () => screen.findByRole('region', { name: 'Entries' });
const titles = async () =>
  [...(await entries()).querySelectorAll('[data-slot="entry-title"]')].map((node) => node.textContent);
const at = (router: { state: { location: { pathname: string } } }, path: string) =>
  waitFor(() => expect(router.state.location.pathname).toBe(path));
const openMenu = async (name: string | RegExp) =>
  user.click(await within(await entries()).findByRole('button', { name }));
/** The Add menu of the day: its tile. */
async function add(tile: string) {
  await user.click(await screen.findByRole('button', { name: 'Add to this day' }));
  const sheet = await screen.findByRole('dialog', { name: 'Add to Fri, Oct 23' });
  await user.click(within(sheet).getByRole('button', { name: new RegExp(`^${tile}`) }));
}
async function chooseFood() {
  await user.type(await screen.findByLabelText('Search or add a food'), rice.name);
  const found = await screen.findByRole('list', { name: 'Matching foods' });
  await user.click(await within(found).findByRole('button', { name: rice.name }));
}
async function chooseGas() {
  await user.click(await screen.findByRole('button', { name: 'Gas' }));
  await user.click(within(await screen.findByRole('radiogroup', { name: 'How strong?' })).getByRole('radio', { name: /^3/ }));
}
const save = () => user.click(screen.getByRole('button', { name: /^Save/ }));

describe('one day', () => {
  it('AC-6: meals and symptoms in one list, newest first, under the day’s name', async () => {
    await log('2026-10-23T14:00:00.000Z', 'breakfast');
    await gas('2026-10-23T16:00:00.000Z');
    await log('2026-10-23T23:00:00.000Z', 'dinner');
    await log('2026-10-24T14:00:00.000Z', 'snack');
    renderApp(test, `/journal/${PAST}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Yesterday' })).toBeInTheDocument();
    expect(screen.getByText('Friday, October 23')).toBeInTheDocument();
    await waitFor(async () => expect(await titles()).toHaveLength(3));
    expect(await titles()).toEqual(['6:00 PM · Dinner', expect.stringMatching(/^Gas/), '9:00 AM · Breakfast']);
  });

  it('AC-6, E1: Delete then Undo brings back the same meal and the same symptom', async () => {
    const meal = await log('2026-10-23T14:00:00.000Z', 'breakfast');
    const symptom = (await gas('2026-10-23T16:00:00.000Z')).reactions[0]!;
    renderApp(test, `/journal/${PAST}`);
    await openMenu('Actions for breakfast');
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(async () => expect(await test.repos.meals.get(meal.id)).toBeUndefined());
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect((await test.repos.meals.get(meal.id))?.items).toEqual(meal.items));
    await openMenu('Actions for Gas');
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect(await test.repos.reactions.get(symptom.id)).toBeDefined());
    await waitFor(async () => expect(await titles()).toHaveLength(2));
  });

  it('AC-11: previous and next day, and no next day on today', async () => {
    const { router } = renderApp(test, `/journal/${PAST}`);
    await user.click(await screen.findByRole('link', { name: 'Next day, Today' }));
    await at(router, '/journal/2026-10-24');
    expect(screen.queryByRole('link', { name: /Next day/ })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('link', { name: 'Previous day, Yesterday' }));
    await user.click(await screen.findByRole('link', { name: 'Previous day, Thu, Oct 22' }));
    await at(router, '/journal/2026-10-22');
  });

  it('E6: a future or impossible date shows the list of days', async () => {
    const { router } = renderApp(test, '/journal/2026-10-30');
    await at(router, '/journal');
    cleanup();
    renderApp(test, '/journal/2026-02-31');
    expect(await screen.findByRole('heading', { level: 1, name: 'Journal' })).toBeInTheDocument();
  });

  it('E5, AC-10: an entry keeps its day after flying west, even when that day is tomorrow here', async () => {
    test.clock.setTz('Asia/Tokyo'); // 2:40 AM on Oct 25 there
    expect(await log(NOW)).toMatchObject({ localDate: '2026-10-25' });
    test.clock.setTz('America/Chicago');
    renderApp(test, '/journal');
    await user.click(await screen.findByRole('link', { name: /^Sun, Oct 25.*1 meal/ }));
    await waitFor(async () => expect(await titles()).toEqual(['2:40 AM · Lunch']));
    expect(screen.queryByRole('button', { name: 'Add to this day' })).not.toBeInTheDocument();
  });

  it('AC-9: moving a meal to another date takes it off this day and puts it on the other', async () => {
    const meal = await log('2026-10-23T14:00:00.000Z');
    renderApp(test, `/journal/${PAST}`);
    await waitFor(async () => expect(await titles()).toHaveLength(1));
    await test.services.meals.updateMeal(meal.id, { eatenAt: '2026-10-22T14:00:00.000Z', mealType: 'lunch', items: [item] });
    await waitFor(async () => expect(await titles()).toHaveLength(0));
    cleanup();
    renderApp(test, '/journal');
    expect(await screen.findByRole('link', { name: /^Thu, Oct 22.*1 meal/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Yesterday/ })).not.toBeInTheDocument();
  });

  it('E5: a check-in dated tomorrow here is shown on its day, without a way to open it', async () => {
    test.clock.setTz('Asia/Tokyo');
    await test.services.dailyHealth.patch('2026-10-25', { overall: 6 });
    test.clock.setTz('America/Chicago');
    const { router } = renderApp(test, '/journal');
    await user.click(await screen.findByRole('link', { name: /^Sun, Oct 25/ }));
    expect(await screen.findByText(/^Checked in · Overall 6/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/journal/2026-10-25');
  });

  it('E5: Undo on a day that is tomorrow here stays on the day', async () => {
    test.clock.setTz('Asia/Tokyo');
    await log(NOW);
    test.clock.setTz('America/Chicago');
    const { router } = renderApp(test, '/journal/2026-10-25');
    await openMenu('Actions for lunch');
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('No entries on this day.')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect(await titles()).toHaveLength(1));
    expect(router.state.location.pathname).toBe('/journal/2026-10-25');
  });

  it('a failed Delete says the entry is still saved', async () => {
    await log('2026-10-23T14:00:00.000Z');
    vi.spyOn(test.services.meals, 'deleteMeal').mockRejectedValue(new Error('full'));
    renderApp(test, `/journal/${PAST}`);
    await openMenu('Actions for lunch');
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Your entry is still saved');
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
  });

  it('a failed Undo keeps Undo, so it can be tried again', async () => {
    const meal = await log('2026-10-23T14:00:00.000Z');
    const spy = vi.spyOn(test.services.meals, 'restoreMeal').mockRejectedValue(new Error('full'));
    renderApp(test, `/journal/${PAST}`);
    await openMenu('Actions for lunch');
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't restore just now. Try again.");
    spy.mockRestore();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect(await test.repos.meals.get(meal.id)).toBeDefined());
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('E8: when nothing can be read, the check-in too, the day offers Try again', async () => {
    vi.spyOn(test.repos.meals, 'listByLocalDate').mockRejectedValue(new Error('read failed'));
    vi.spyOn(test.repos.dailyHealth, 'getByLocalDate').mockRejectedValue(new Error('read failed'));
    renderApp(test, `/journal/${PAST}`);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByText(/Something went wrong/)).not.toBeInTheDocument();
  });

  it('E8: a failed read offers Try again, not "No entries"', async () => {
    const spy = vi.spyOn(test.repos.meals, 'listByLocalDate').mockRejectedValue(new Error('read failed'));
    renderApp(test, `/journal/${PAST}`);
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load your entries");
    expect(screen.queryByText('No entries on this day.')).not.toBeInTheDocument();
    spy.mockRestore();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No entries on this day.')).toBeInTheDocument();
  });
});

describe('adding to a day', () => {
  it.each([
    ['Meal', 'lunch'],
    ['Drink', 'drink'],
  ])('AC-7: a %s starts on that day at this clock time, is stored there, and returns to the day', async (tile, type) => {
    const { router } = renderApp(test, `/journal/${PAST}`);
    await add(tile);
    await at(router, '/log/meal/new');
    expect(await screen.findByText('Yesterday 12:40 PM')).toBeInTheDocument();
    await chooseFood();
    await save();
    await at(router, `/journal/${PAST}`);
    const [saved] = await test.repos.meals.listByLocalDate(PAST);
    expect(saved).toMatchObject({ mealType: type, eatenAt: '2026-10-23T17:40:00.000Z' });
    await waitFor(async () => expect(await titles()).toHaveLength(1));
    expect(screen.queryByText(/^Saved to/)).not.toBeInTheDocument();
  });

  it('AC-7: a symptom is stored on that day and returns to it with "Symptom saved."', async () => {
    const { router } = renderApp(test, `/journal/${PAST}`);
    await add('Symptom');
    await user.click(await screen.findByRole('button', { name: /Not food-related/ }));
    await chooseGas();
    await save();
    await at(router, `/journal/${PAST}`);
    expect(await test.repos.reactions.listByLocalDate(PAST)).toHaveLength(1);
    expect(await screen.findByText('Symptom saved.')).toBeInTheDocument();
  });

  it('AC-7: a check-in opens for that day and Done returns to it', async () => {
    const { router } = renderApp(test, `/journal/${PAST}`);
    await add('Check-in');
    await at(router, `/log/checkin/${PAST}`);
    await user.click(await screen.findByRole('button', { name: 'Done' }));
    await at(router, `/journal/${PAST}`);
  });

  it('"+ Log that meal" from a symptom keeps the day all the way back', async () => {
    const { router } = renderApp(test, `/journal/${PAST}`);
    await add('Symptom');
    await user.click(await screen.findByRole('button', { name: 'Earlier meal…' }));
    await user.click(await screen.findByRole('button', { name: /Log that meal/ }));
    await at(router, '/log/meal/new');
    expect(await screen.findByText('Yesterday 12:40 PM')).toBeInTheDocument();
    await chooseFood();
    await save();
    await at(router, '/log/reaction/new');
    await chooseGas();
    await save();
    await at(router, `/journal/${PAST}`);
    expect((await test.repos.reactions.listByLocalDate(PAST))[0]?.mealIds).toHaveLength(1);
  });

  it('Cancel on a symptom, new or stored, returns to the day', async () => {
    await gas('2026-10-23T16:00:00.000Z');
    const { router } = renderApp(test, `/journal/${PAST}`);
    await add('Symptom');
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    await at(router, `/journal/${PAST}`);
    await openMenu('Actions for Gas');
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/log\/reaction\//));
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    await at(router, `/journal/${PAST}`);
  });

  it('"Log symptom after this" starts on that day, never before the meal', async () => {
    await log('2026-10-23T23:00:00.000Z', 'dinner'); // 6 PM, later than the clock time now
    const { router } = renderApp(test, `/journal/${PAST}`);
    await openMenu('Actions for dinner');
    await user.click(await screen.findByRole('button', { name: 'Log symptom after this' }));
    expect(await screen.findByText('Yesterday 6:00 PM')).toBeInTheDocument();
    await chooseGas();
    await save();
    await at(router, `/journal/${PAST}`);
    expect(await test.repos.reactions.listByLocalDate(PAST)).toHaveLength(1);
  });

  it('"Log again" is for now: the day it returns to says "Saved to today."', async () => {
    await log('2026-10-23T14:00:00.000Z', 'breakfast');
    const { router } = renderApp(test, `/journal/${PAST}`);
    await openMenu('Actions for breakfast');
    await user.click(await screen.findByRole('button', { name: 'Log again' }));
    expect(await screen.findByText(/^Now · /)).toBeInTheDocument();
    await save();
    await at(router, `/journal/${PAST}`);
    expect(await screen.findByText('Saved to today.')).toBeInTheDocument();
    expect(await test.repos.meals.listByLocalDate('2026-10-24')).toHaveLength(1);
    expect(await test.repos.meals.listByLocalDate(PAST)).toHaveLength(1);
  });

  it('AC-8, E3: a waiting draft keeps its own date on Continue; Start new uses the day', async () => {
    await test.repos.drafts.put('form:meal-new', {
      eatenAt: '2026-10-22T14:00:00.000Z',
      mealType: 'breakfast',
      mealTypeTouched: true,
      drinkMode: false,
      items: [{ ...item, id: '00000000-0000-4000-8000-000000000001' }],
    });
    const { router } = renderApp(test, `/journal/${PAST}`);
    await add('Meal');
    await user.click(await screen.findByRole('button', { name: /Continue/ }));
    expect(await screen.findByText('Oct 22, 9:00 AM')).toBeInTheDocument();
    await save();
    await at(router, `/journal/${PAST}`);
    expect(await screen.findByText('Saved to October 22.')).toBeInTheDocument();
  });

  it('AC-8, E3: Start new drops the waiting draft and uses the day', async () => {
    await test.repos.drafts.put('form:meal-new', {
      eatenAt: '2026-10-22T14:00:00.000Z',
      mealType: 'breakfast',
      mealTypeTouched: true,
      drinkMode: false,
      items: [{ ...item, id: '00000000-0000-4000-8000-000000000001' }],
    });
    const { router } = renderApp(test, `/journal/${PAST}`);
    await add('Meal');
    await user.click(await screen.findByRole('button', { name: /Start new/ }));
    expect(await screen.findByText('Yesterday 12:40 PM')).toBeInTheDocument();
    await chooseFood();
    await save();
    await at(router, `/journal/${PAST}`);
    expect(await test.repos.meals.listByLocalDate(PAST)).toHaveLength(1);
    expect(await test.repos.meals.listByLocalDate('2026-10-22')).toHaveLength(0);
  });

  it('"Saved to today." is not shown again after a later save on the day', async () => {
    await log('2026-10-23T14:00:00.000Z', 'breakfast');
    const { router } = renderApp(test, `/journal/${PAST}`);
    await openMenu('Actions for breakfast');
    await user.click(await screen.findByRole('button', { name: 'Log again' }));
    await screen.findByText(/^Now · /);
    await save();
    expect(await screen.findByText('Saved to today.')).toBeInTheDocument();
    await add('Meal');
    await chooseFood();
    await save();
    await at(router, `/journal/${PAST}`);
    await waitFor(async () => expect(await titles()).toHaveLength(2));
    expect(screen.queryByText('Saved to today.')).not.toBeInTheDocument();
  });

  it('AC-9: moving a meal or a symptom with Edit says where it went', async () => {
    await log('2026-10-23T14:00:00.000Z', 'breakfast');
    await gas('2026-10-23T16:00:00.000Z');
    const { router } = renderApp(test, `/journal/${PAST}`);
    for (const name of ['Actions for breakfast', 'Actions for Gas']) {
      await openMenu(name);
      await user.click(await screen.findByRole('button', { name: 'Edit' }));
      await user.click(await screen.findByRole('button', { name: 'Now' }));
      await save();
      await at(router, `/journal/${PAST}`);
      expect(await screen.findByText('Saved to today.')).toBeInTheDocument();
    }
    expect(await test.repos.meals.listByLocalDate('2026-10-24')).toHaveLength(1);
    expect(await test.repos.reactions.listByLocalDate('2026-10-24')).toHaveLength(1);
  });

  it('editing a meal without moving it shows no message', async () => {
    await log('2026-10-23T14:00:00.000Z', 'breakfast');
    const { router } = renderApp(test, `/journal/${PAST}`);
    await openMenu('Actions for breakfast');
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    await user.type(await screen.findByLabelText(/Notes/), 'slow');
    await save();
    await at(router, `/journal/${PAST}`);
    await waitFor(async () => expect(await titles()).toHaveLength(1));
    expect(screen.queryByText(/^Saved to/)).not.toBeInTheDocument();
  });

  it('E4: a failed save keeps the form and its date', async () => {
    vi.spyOn(test.services.meals, 'logMeal').mockRejectedValue(new Error('full'));
    const { router } = renderApp(test, `/journal/${PAST}`);
    await add('Meal');
    await chooseFood();
    await save();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/log/meal/new');
    expect(screen.getByText('Yesterday 12:40 PM')).toBeInTheDocument();
  });

  it('on today’s page entries start as now', async () => {
    renderApp(test, '/journal/2026-10-24');
    await user.click(await screen.findByRole('button', { name: 'Add to this day' }));
    await user.click(await screen.findByRole('button', { name: 'Meal' }));
    expect(await screen.findByText(/^Now · /)).toBeInTheDocument();
  });
});
