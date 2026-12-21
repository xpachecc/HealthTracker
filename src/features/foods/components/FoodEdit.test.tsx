// Spec 004 T32 (AC38–AC40): food edit fields, conditional ml field, "From built-in guide", collision, delete vs hide.
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SEED_FOODS } from '../../../domain/reference/seed-foods';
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

async function userFood(name: string, brand?: string) {
  return test.uow.run(
    ['foods', 'changes'],
    async () => (await test.services.foods.resolveOrCreate(name, brand, { unit: 'cup', isFluid: false })).food,
  );
}

async function open(foodId: string) {
  const view = renderApp(test, `/progress/foods/${foodId}/edit`);
  await screen.findByRole('heading', { level: 1, name: 'Edit food' });
  return view;
}

describe('fields (T32, AC38)', () => {
  it('shows every AC38 field; "Volume per unit (ml)" only for piece/serving/bites/sips', async () => {
    await open(seed('water').id);
    for (const label of [
      'Name',
      'Brand (optional)',
      'Category',
      'Default unit',
      'Default amount',
      'Default preparation',
      'Protein (g) per default unit',
      'Fiber (g) per default unit',
      'Counts as a drink (fluids)',
      'Usually introduced at',
    ]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByRole('group', { name: 'Tags' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Volume per unit (ml)')).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Default unit'), 'piece');
    expect(screen.getByLabelText('Volume per unit (ml)')).toBeInTheDocument();
  });

  it('seed stage unchanged → "From built-in guide"; changing it removes the line; "Not set" is offered', async () => {
    await open(seed('water').id);
    expect(screen.getByLabelText('Usually introduced at')).toHaveValue('clear_liquid');
    expect(screen.getByText('From built-in guide')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Usually introduced at'), 'Not set');
    expect(screen.queryByText('From built-in guide')).not.toBeInTheDocument();
  });

  it('saves edits (incl. ml per unit and clearing the stage) and returns to the detail', async () => {
    const { router } = await open(seed('ice_pop').id);
    await userEvent.type(screen.getByLabelText('Volume per unit (ml)'), '60');
    await userEvent.selectOptions(screen.getByLabelText('Usually introduced at'), 'Not set');
    await userEvent.click(screen.getByRole('button', { name: 'High fiber' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/progress/foods/${seed('ice_pop').id}`));
    const saved = await test.repos.foods.get(seed('ice_pop').id);
    expect(saved).toMatchObject({ mlPerUnit: 60, tags: ['high_sugar', 'high_fiber'], tolerance: 'not_tried' });
    expect(saved).not.toHaveProperty('earliestStage');
  });
});

describe('collision (AC39)', () => {
  it('refuses a rename to another live food\'s name + brand with "You already have a food called <name>."', async () => {
    const custard = await userFood('Custard');
    await open(custard.id);
    const name = screen.getByLabelText('Name');
    await userEvent.clear(name);
    await userEvent.type(name, 'Milk');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('You already have a food called Milk.');
    expect((await test.repos.foods.get(custard.id))?.name).toBe('Custard');
  });
});

describe('delete vs hide (AC40)', () => {
  it('an unused food offers "Delete food"; it is soft-deleted and Undo on the list restores it', async () => {
    const custard = await userFood('Custard');
    const { router } = await open(custard.id);
    expect(screen.queryByRole('button', { name: 'Hide from recents and search' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Delete food' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/progress/foods'));
    expect((await test.db.foods.get(custard.id))?.deletedAt).toBeDefined();
    await userEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect((await test.db.foods.get(custard.id))?.deletedAt).toBeUndefined());
  });

  it('a food referenced by a deleted meal offers only "Hide from recents and search"', async () => {
    const { meal } = await test.services.meals.logMeal({
      eatenAt: '2026-10-24T17:00:00.000Z',
      mealType: 'snack',
      items: [{ foodName: 'Custard', preparation: 'baked', quantity: 1, unit: 'cup', isFluid: false }],
    });
    await test.services.meals.deleteMeal(meal.id);
    const custard = await test.repos.foods.findLiveByKey('custard', '');
    await open(custard?.id ?? '');
    expect(screen.queryByRole('button', { name: 'Delete food' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Hide from recents and search' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Hidden from recents and search.');
    expect((await test.repos.foods.get(custard?.id ?? ''))?.hiddenAt).toBe('2026-10-24T17:40:00.000Z');
  });
});
