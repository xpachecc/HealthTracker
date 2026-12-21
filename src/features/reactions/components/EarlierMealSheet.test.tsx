// Spec 005 D3 / T4 (AC4): "Earlier meal…" picker — older meals by local day, no age cap, date jump, multi-select —
// and the "+ Log that meal" round trip that keeps the reaction draft and returns with the new meal selected.
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { MealType } from '../../../domain/schemas/meal';
import { buildMealItem } from '../../../test/factories/meal';
import { FixedClock } from '../../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';
import { NEW_REACTION_DRAFT_ID, type ReactionFormState } from '../hooks/useReactionDraft';

const NOW = '2026-10-24T18:55:00.000Z'; // 1:55 PM Chicago
let test: TestServices;
const ids: Record<string, string> = {};

beforeEach(async () => {
  test = await createTestServices({ clock: new FixedClock(NOW, 'America/Chicago') });
  await test.services.profile.completeOnboarding();
  await meal('lunch', '2026-10-24T17:40:00.000Z', 'lunch', ['Broth']); // in the window
  await meal('breakfast', '2026-10-24T12:00:00.000Z', 'breakfast', ['Oatmeal']); // 7 AM, outside 6 h
  await meal('dinner', '2026-10-23T23:30:00.000Z', 'dinner', ['Rice']); // Oct 23 6:30 PM
  await meal('yearAgo', '2025-10-20T17:00:00.000Z', 'lunch', ['Soup']); // no age limit
});

afterEach(async () => {
  cleanup();
  await test.dispose();
});

async function meal(name: string, eatenAt: string, mealType: MealType, foods: string[]) {
  const saved = await test.repos.meals.put({
    id: crypto.randomUUID(),
    eatenAt,
    mealType,
    items: foods.map((foodName) => buildMealItem({ id: crypto.randomUUID(), foodName })),
  });
  ids[name] = saved.id;
}

async function openSheet() {
  const view = renderApp(test, '/log/reaction/new');
  await userEvent.click(await screen.findByRole('button', { name: 'Earlier meal…' }));
  return { ...view, sheet: await screen.findByRole('dialog', { name: 'Earlier meal' }) };
}

describe('Earlier meal picker (T4)', () => {
  it('lists meals older than the window grouped by local day, newest first, with no age limit', async () => {
    const { sheet } = await openSheet();
    await within(sheet).findByText('Breakfast · 7:00 AM');
    const days = within(sheet).getAllByRole('region');
    expect(days.map((day) => day.getAttribute('aria-label'))).toEqual(['Sat, Oct 24', 'Fri, Oct 23', 'Mon, Oct 20']);
    expect(within(days[0] as HTMLElement).getAllByRole('checkbox')).toHaveLength(1);
    expect(within(sheet).queryByText(/Broth/)).toBeNull();
    expect(within(sheet).getByText('Soup')).toBeInTheDocument();
  });

  it('the date jump starts the list at the chosen day', async () => {
    const { sheet } = await openSheet();
    await within(sheet).findByText('Breakfast · 7:00 AM');
    await userEvent.type(within(sheet).getByLabelText('Go to date'), '2026-10-23');
    await waitFor(() =>
      expect(
        within(sheet)
          .getAllByRole('region')
          .map((day) => day.getAttribute('aria-label')),
      ).toEqual(['Fri, Oct 23', 'Mon, Oct 20']),
    );
  });

  it('multi-select adds the meals to the selection, marked "outside the usual window"', async () => {
    const { sheet } = await openSheet();
    await userEvent.click(await within(sheet).findByRole('checkbox', { name: /Breakfast/ }));
    await userEvent.click(within(sheet).getByRole('checkbox', { name: /Dinner/ }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add (2)' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await screen.findByRole('checkbox', { name: /Breakfast/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Dinner/ })).toBeChecked();
    expect(screen.getAllByText('outside the usual window')).toHaveLength(2);
    expect(screen.getByRole('checkbox', { name: /Lunch/ })).not.toBeChecked();
  });
});

describe('"+ Log that meal" round trip (T4, AC4)', () => {
  it('opens the meal form with the reaction draft kept, and returns with the new meal selected', async () => {
    const reaction: ReactionFormState = {
      observedAt: NOW,
      mealIds: [],
      notFoodRelated: false,
      symptoms: [{ code: 'lower_gi.gas' }],
      severity: 3,
      perSymptomSeverity: false,
      vomitCount: 1,
      notes: 'kept',
    };
    await test.repos.drafts.put(NEW_REACTION_DRAFT_ID, reaction);
    await test.repos.drafts.put('form:meal-new', {
      eatenAt: '2026-10-24T18:30:00.000Z',
      mealType: 'snack',
      mealTypeTouched: true,
      drinkMode: false,
      items: [
        {
          id: crypto.randomUUID(),
          foodName: 'custard',
          preparation: 'baked',
          quantity: 1,
          unit: 'cup',
          isFluid: false,
        },
      ],
    });
    const { router } = renderApp(test, '/log/reaction/new');
    await userEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    await userEvent.click(screen.getByRole('button', { name: 'Earlier meal…' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: '+ Log that meal' }));
    await screen.findByRole('heading', { level: 1, name: 'Log meal' });
    expect(router.state.location.pathname).toBe('/log/meal/new');
    expect(router.state.location.state).toEqual({ returnTo: '/log/reaction/new' });
    await waitFor(async () => expect((await test.db.drafts.get(NEW_REACTION_DRAFT_ID))?.data).toEqual(reaction));

    await userEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save meal (1 item)' }));
    await screen.findByRole('heading', { level: 1, name: 'Log symptom' });
    const [snack] = await test.repos.meals.listSuggestions(NOW, 60);
    expect(router.state.location.pathname).toBe('/log/reaction/new');
    expect(screen.queryByText(/Continue your symptom/)).toBeNull();
    expect(await screen.findByRole('checkbox', { name: /Snack/ })).toBeChecked();
    expect(snack?.items[0]?.foodName).toBe('custard');
    expect(screen.getByLabelText('Notes (optional)')).toHaveValue('kept');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('Symptom saved.');
    expect((await test.repos.reactions.all())[0]?.mealIds).toEqual([snack?.id]);
  });
});
