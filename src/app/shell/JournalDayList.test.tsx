// Spec 016 FR-1 to FR-5: the Journal's list of days (AC-1 to AC-5, E8).
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MealType } from '../../domain/schemas/meal';
import { SEED_FOODS } from '../../domain/reference/seed-foods';
import { addDays } from '../../domain/journal/day-list';
import { FixedClock } from '../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import { renderApp } from '../../test/utils/renderApp';

const NOW = '2026-10-24T17:40:00.000Z'; // Sat, 12:40 PM Chicago
const EMPTY = 'Your entries will appear here, grouped by day.';
let test: TestServices;

beforeEach(async () => {
  test = await createTestServices({ clock: new FixedClock(NOW, 'America/Chicago') });
  await test.services.profile.completeOnboarding();
  await test.services.foodSeeds.ensureSeeds();
});

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await test.dispose();
});

const food = SEED_FOODS[0]!;
const log = (date: string, mealType: MealType = 'lunch', time = '17:00') =>
  test.services.meals.logMeal({
    eatenAt: `${date}T${time}:00.000Z`,
    mealType,
    items: [{ foodId: food.id, foodName: food.name, preparation: 'as_is', quantity: 1, unit: food.defaultUnit, isFluid: false }],
  });
const symptoms = (date: string, count = 1) =>
  test.services.reactions.logReaction({
    observedAt: `${date}T18:00:00.000Z`,
    mealIds: [],
    notFoodRelated: true,
    symptoms: ['lower_gi.gas', 'lower_gi.bloating'].slice(0, count).map((code) => ({ code, severity: 3 })),
  });

async function rows() {
  const list = await screen.findByRole('region', { name: 'Days' });
  return within(list)
    .getAllByRole('link')
    .map((link) => link.textContent);
}

describe('list of days', () => {
  it('AC-1, AC-2: newest first, Today first, one symptom entry counted once, "Checked in"', async () => {
    await log('2026-10-23', 'breakfast', '13:00');
    await log('2026-10-23', 'lunch');
    await log('2026-10-23', 'drink', '19:00');
    await symptoms('2026-10-23', 2);
    await test.services.dailyHealth.patch('2026-10-23', { mood: 6 });
    await log('2026-10-20', 'dinner');
    renderApp(test, '/journal');
    expect(await rows()).toEqual([
      'Today',
      'Yesterday, 2 meals · 1 drink · 1 symptom, Checked in',
      'Tue, Oct 20, 1 meal',
    ]);
    expect(screen.queryByText(EMPTY)).not.toBeInTheDocument();
    expect(document.body.textContent ?? '').not.toMatch(/miss|streak|in a row/i);
  });

  it('lists days that only have a check-in, a symptom or a stage change; leaves out deleted entries', async () => {
    await test.services.dailyHealth.patch('2026-10-22', { mood: 6 });
    await symptoms('2026-10-21');
    await test.services.dietStages.setInitialStage('full_liquid', '2026-10-15');
    await test.services.dietStages.changeStage('soft', '2026-10-19');
    await test.services.meals.deleteMeal((await log('2026-10-18')).meal.id);
    renderApp(test, '/journal');
    expect(await rows()).toEqual([
      'Today, ⑤ Soft foods',
      'Thu, Oct 22, ⑤ Soft foods, Checked in',
      'Wed, Oct 21, ⑤ Soft foods, 1 symptom',
      'Mon, Oct 19, ⑤ Moved to Soft foods',
      'Thu, Oct 15, ③ Started Full liquid',
    ]);
  });

  it('AC-3: 30 days, then "Show earlier days" adds the rest and goes away', async () => {
    for (let i = 1; i <= 32; i++) await log(addDays('2026-10-24', -i));
    const user = userEvent.setup();
    renderApp(test, '/journal');
    expect(await rows()).toHaveLength(30);
    await user.click(screen.getByRole('button', { name: 'Show earlier days' }));
    // 33 days load here, which can pass the usual limits on GitHub's machine. Waiting by text is quicker than by role.
    await waitFor(() => expect(screen.getAllByText('1 meal')).toHaveLength(32), { timeout: 10_000 });
    expect(await rows()).toHaveLength(33);
    expect(screen.queryByRole('button', { name: 'Show earlier days' })).not.toBeInTheDocument();
  }, 20_000);

  it('AC-5: "Another day" opens an empty day, and refuses a day after today', async () => {
    const user = userEvent.setup();
    const { router } = renderApp(test, '/journal');
    await user.click(await screen.findByRole('button', { name: 'Another day' }));
    const field = screen.getByLabelText('Choose a day', { selector: 'input' });
    expect(field).toHaveAttribute('max', '2026-10-24');
    await user.clear(field);
    await user.type(field, '2026-10-25');
    await user.click(screen.getByRole('button', { name: 'Open day' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Choose today or an earlier day.');
    expect(router.state.location.pathname).toBe('/journal');
    await user.clear(field);
    await user.type(field, '2026-09-02');
    await user.click(screen.getByRole('button', { name: 'Open day' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/journal/2026-09-02'));
  });

  it('AC-4: the empty message shows only without entries, and offers Add', async () => {
    const user = userEvent.setup();
    renderApp(test, '/journal');
    expect(await screen.findByText(EMPTY)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add an entry' }));
    expect(await screen.findByRole('dialog', { name: 'Add' })).toBeInTheDocument();
  });

  it('E8: a failed read says so without the empty message, and Try again loads the days', async () => {
    await log('2026-10-23');
    const spy = vi.spyOn(test.repos.meals, 'newestLocalDates').mockRejectedValue(new Error('read failed'));
    const user = userEvent.setup();
    renderApp(test, '/journal');
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load your entries. They are still saved.");
    expect(screen.queryByText(EMPTY)).not.toBeInTheDocument();
    spy.mockRestore();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await rows()).toContain('Yesterday, 1 meal');
  });
});
