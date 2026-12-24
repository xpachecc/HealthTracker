// Spec 004 T25 (UI part: AC28–AC30), AC2 (chip adds one item with last-used values), AC7 (exact name hides "+ Add"),
// AC5 (typed new food), 30-item limit.
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SEED_FOODS } from '../../../domain/reference/seed-foods';
import { NEW_MEAL_DRAFT_ID, type MealFormState } from '../hooks/useMealDraft';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { FixedClock } from '../../../test/utils/FixedClock';
import { renderApp } from '../../../test/utils/renderApp';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices({ clock: new FixedClock('2026-10-24T17:40:00.000Z', 'America/Chicago') });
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

/** Logs one past meal per food, oldest first, so the last one is the most recent. */
async function logPast(names: string[]) {
  for (const [i, name] of names.entries()) {
    test.clock.set(new Date(Date.parse('2026-10-20T12:00:00.000Z') + i * 60_000));
    await test.services.meals.logMeal({
      eatenAt: test.clock.now().toISOString(),
      mealType: 'snack',
      items: [{ foodName: name, preparation: 'as_is', quantity: 1, unit: 'cup', isFluid: false }],
    });
  }
  test.clock.set('2026-10-24T17:40:00.000Z');
}

async function open(path = '/log/meal/new') {
  const view = renderApp(test, path, [], { liveRegion: true });
  await screen.findByRole('heading', { level: 1 });
  return view;
}

const recent = () => screen.findByRole('region', { name: 'Recent' });
const chipNames = (region: HTMLElement) =>
  within(region)
    .getAllByRole('button')
    .map((b) => b.textContent ?? '')
    .filter((t) => t !== ''); // the menu buttons show only an icon

describe('Recent chips (T25, AC28)', () => {
  it('shows the 12 most recent foods newest first, collapsed with "+ N more"', async () => {
    await logPast(Array.from({ length: 15 }, (_, i) => `Food ${i + 1}`));
    await open();
    const region = await recent();
    expect(chipNames(region)).toEqual(['Food 15', 'Food 14', 'Food 13', 'Food 12', 'Food 11', 'Food 10', '+ 6 more']);
    await userEvent.click(within(region).getByRole('button', { name: '+ 6 more' }));
    expect(chipNames(region)).toEqual(Array.from({ length: 12 }, (_, i) => `Food ${15 - i}`));
  });

  it('hiding a chip removes it from Recent (AC30)', async () => {
    await logPast(['Toast', 'Rice']);
    await open();
    const region = await recent();
    await userEvent.click(within(region).getByRole('button', { name: 'More options for Toast' }));
    await userEvent.click(
      within(await screen.findByRole('dialog', { name: 'Toast' })).getByRole('button', { name: 'Hide from recents' }),
    );
    await waitFor(() => expect(chipNames(region)).toEqual(['Rice']));
  });

  it('starring adds the food to Favorites ★ and un-starring removes it (AC29)', async () => {
    await logPast(['Toast']);
    await open();
    await userEvent.click(within(await recent()).getByRole('button', { name: 'More options for Toast' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Add to favorites' }));
    const favorites = await screen.findByRole('region', { name: 'Favorites ★' });
    expect(chipNames(favorites)).toEqual(['Toast']);
    await userEvent.click(within(favorites).getByRole('button', { name: 'More options for Toast' }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove from favorites' }),
    );
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Favorites ★' })).not.toBeInTheDocument());
  });
});

describe('adding foods', () => {
  it('AC2: a chip adds exactly one item with the last-used values and enables Save', async () => {
    await test.services.meals.logMeal({
      eatenAt: '2026-10-23T17:00:00.000Z',
      mealType: 'lunch',
      items: [
        {
          foodId: seed('rice_white').id,
          foodName: 'White rice',
          preparation: 'steamed',
          quantity: 0.75,
          unit: 'cup',
          percentEaten: 50,
          brand: 'Uncle Ben',
          isFluid: false,
        },
      ],
    });
    await open();
    await userEvent.click(within(await recent()).getByRole('button', { name: 'White rice' }));
    expect(await screen.findByRole('button', { name: 'Save meal (1 item)' })).toBeEnabled();
    await waitFor(async () => expect((await test.db.drafts.get(NEW_MEAL_DRAFT_ID))?.data).toBeDefined());
    const draft = (await test.db.drafts.get(NEW_MEAL_DRAFT_ID))?.data as MealFormState;
    expect(draft.items).toHaveLength(1);
    expect(draft.items[0]).toMatchObject({
      foodName: 'White rice',
      preparation: 'steamed',
      quantity: 0.75,
      unit: 'cup',
      percentEaten: 50,
      brand: 'Uncle Ben',
      isFluid: false,
    });
    expect(screen.getByTestId('live-region')).toHaveTextContent('White rice added. 1 item.');
  });

  it('AC7: typing an existing name lists it and offers no "+ Add" row; a new name offers it (AC5)', async () => {
    await open();
    await userEvent.type(screen.getByLabelText('Search or add a food'), 'Chicken Broth, clear');
    const results = screen.getByRole('list', { name: 'Matching foods' });
    expect(await within(results).findByRole('button', { name: 'Chicken broth, clear' })).toBeInTheDocument();
    expect(within(results).queryByRole('button', { name: /\+ Add/ })).not.toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('Search or add a food'));
    await userEvent.type(screen.getByLabelText('Search or add a food'), 'custard');
    await userEvent.click(screen.getByRole('button', { name: '+ Add “custard” as a new food' }));
    expect(screen.getByText('custard')).toBeInTheDocument();
    expect(screen.getByLabelText('Search or add a food')).toHaveValue('');
    expect(await test.repos.foods.findLiveByKey('custard', '')).toBeUndefined();
  });

  it('a new food opens with "As is" chosen and saves on the first tap (AC12)', async () => {
    await open();
    await userEvent.type(screen.getByLabelText('Search or add a food'), 'custard');
    await userEvent.click(screen.getByRole('button', { name: '+ Add “custard” as a new food' }));
    expect(await screen.findByRole('button', { name: 'As is' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: /^Save meal/ }));
    await waitFor(async () => expect(await test.db.meals.count()).toBe(1));
    expect((await test.db.meals.toArray())[0]?.items[0]).toMatchObject({ foodName: 'custard', preparation: 'as_is' });
  });

  it('a search result adds the food with its defaults', async () => {
    await open();
    await userEvent.type(screen.getByLabelText('Search or add a food'), 'water');
    await userEvent.click(await screen.findByRole('button', { name: 'Water' }));
    await waitFor(async () => expect((await test.db.drafts.get(NEW_MEAL_DRAFT_ID))?.data).toBeDefined());
    expect(((await test.db.drafts.get(NEW_MEAL_DRAFT_ID))?.data as MealFormState).items[0]).toMatchObject({
      foodName: 'Water',
      quantity: 8,
      unit: 'fl_oz',
      preparation: 'as_is',
      isFluid: true,
    });
  });

  it('AC9: drink mode lists only fluid foods in Recent', async () => {
    await logPast(['Toast']);
    await test.services.meals.logMeal({
      eatenAt: '2026-10-21T12:00:00.000Z',
      mealType: 'drink',
      items: [
        {
          foodId: seed('water').id,
          foodName: 'Water',
          preparation: 'as_is',
          quantity: 8,
          unit: 'fl_oz',
          isFluid: true,
        },
      ],
    });
    await open('/log/meal/new?type=drink');
    expect(chipNames(await recent())).toEqual(['Water']);
  });

  it('30-item limit disables adding with "A meal can have up to 30 items."', async () => {
    const items = Array.from({ length: 30 }, (_, i) => ({
      id: crypto.randomUUID(),
      foodName: `F${i}`,
      preparation: 'as_is' as const,
      quantity: 1,
      unit: 'cup' as const,
      isFluid: false,
    }));
    await test.repos.drafts.put(NEW_MEAL_DRAFT_ID, {
      eatenAt: '2026-10-24T17:38:00.000Z',
      mealType: 'lunch',
      mealTypeTouched: false,
      drinkMode: false,
      items,
    } satisfies MealFormState);
    await open();
    await userEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(screen.getByText('A meal can have up to 30 items.')).toBeInTheDocument();
    expect(screen.getByLabelText('Search or add a food')).toBeDisabled();
  });
});
