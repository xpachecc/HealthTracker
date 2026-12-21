// Spec 004 item row: T11 (AC10), T12 (AC11), T13 (AC12), T15 (AC14), AC13 quantity messages.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NEW_MEAL_DRAFT_ID, type MealFormItem, type MealFormState } from '../hooks/useMealDraft';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { FixedClock } from '../../../test/utils/FixedClock';
import { renderApp } from '../../../test/utils/renderApp';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices({ clock: new FixedClock('2026-10-24T17:40:00.000Z', 'America/Chicago') });
  await test.services.profile.completeOnboarding();
});

afterEach(async () => {
  cleanup();
  await test.modules.refresh();
  await test.dispose();
});

const baseItem = (extra: Partial<MealFormItem> = {}): MealFormItem => ({
  id: crypto.randomUUID(),
  foodName: 'custard',
  quantity: 1,
  unit: 'cup',
  isFluid: false,
  ...extra,
});

async function openWith(items: MealFormItem[]) {
  const state: MealFormState = {
    eatenAt: '2026-10-24T17:38:00.000Z',
    mealType: 'lunch',
    mealTypeTouched: false,
    drinkMode: false,
    items,
  };
  await test.repos.drafts.put(NEW_MEAL_DRAFT_ID, state);
  const view = renderApp(test, '/log/meal/new', [], { liveRegion: true });
  await userEvent.click(await screen.findByRole('button', { name: 'Continue' }));
  return view;
}

const saveButton = () => screen.getByRole('button', { name: /^Save meal/ });
const draftItems = async () => ((await test.db.drafts.get(NEW_MEAL_DRAFT_ID))?.data as MealFormState).items;

describe('item fields (T11, AC10)', () => {
  it('shows 9 preparation chips with "As is" first, amount stepper/quick chips, 4 unit chips + More, % eaten, More details', async () => {
    await openWith([baseItem()]);
    const prep = screen.getByRole('group', { name: 'Preparation' });
    expect(
      within(prep)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['As is', 'Raw', 'Boiled', 'Steamed', 'Baked', 'Fried', 'Grilled', 'Pureed', 'Other']);
    expect(screen.getByLabelText('Amount')).toHaveValue('1');
    expect(
      within(screen.getByRole('group', { name: 'Quick amounts' }))
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['¼', '½', '1', '1½', '2']);
    const units = screen.getByRole('group', { name: 'Unit' });
    expect(within(units).getAllByRole('button')).toHaveLength(5);
    expect(within(units).getByRole('button', { name: 'cup, cups' })).toHaveAttribute('aria-pressed', 'true');
    expect(
      within(screen.getByRole('group', { name: 'How much did you eat?' }))
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['¼', '½', '¾', 'All']);
    await userEvent.click(screen.getByRole('button', { name: /More details/ }));
    for (const label of ['Brand', 'Protein (g)', 'Fiber (g)', 'Counts toward fluids'])
      expect(screen.getByLabelText(label)).toBeInTheDocument();
  });

  it('More sheet lists all 11 units in Volume / Weight / Count', async () => {
    await openWith([baseItem()]);
    await userEvent.click(within(screen.getByRole('group', { name: 'Unit' })).getByRole('button', { name: /More/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Unit' });
    const group = (name: string) =>
      within(within(sheet).getByRole('region', { name }))
        .getAllByRole('button')
        .map((b) => b.textContent);
    expect(group('Volume')).toEqual(['✓ cup', 'tbsp', 'tsp', 'fl oz', 'ml']);
    expect(group('Weight')).toEqual(['oz', 'g']);
    expect(group('Count')).toEqual(['piece', 'serving', 'bites', 'sips']);
    await userEvent.click(within(sheet).getByRole('button', { name: 'g, grams' }));
    await waitFor(async () => expect((await draftItems())[0]?.unit).toBe('g'));
  });

  it('stepper steps per unit: ¼ for cup, 10 for g; quick chip and typed "1/2" set the amount', async () => {
    await openWith([baseItem(), baseItem({ foodName: 'yogurt', unit: 'g', quantity: 100 })]);
    const [cupRow, gramRow] = screen.getAllByRole('listitem').filter((li) => li.classList.contains('meal-item--row'));
    if (!cupRow || !gramRow) throw new Error('rows');
    await userEvent.click(within(cupRow).getByRole('button', { name: 'Increase amount' }));
    expect(within(cupRow).getByLabelText('Amount')).toHaveValue('1.25');
    await userEvent.click(within(gramRow).getByRole('button', { name: 'Increase amount' }));
    expect(within(gramRow).getByLabelText('Amount')).toHaveValue('110');
    await userEvent.click(
      within(within(cupRow).getByRole('group', { name: 'Quick amounts' })).getByRole('button', { name: '½' }),
    );
    expect(within(cupRow).getByLabelText('Amount')).toHaveValue('0.5');
    fireEvent.change(within(gramRow).getByLabelText('Amount'), { target: { value: '1/2' } });
    await waitFor(async () => expect((await draftItems()).map((i) => i.quantity)).toEqual([0.5, 0.5]));
  });

  it('% eaten: tapping the selected chip clears it (not recorded)', async () => {
    await openWith([baseItem({ preparation: 'baked' })]);
    await userEvent.click(screen.getByRole('button', { name: /^Details for custard/ }));
    const pct = screen.getByRole('group', { name: 'How much did you eat?' });
    await userEvent.click(within(pct).getByRole('button', { name: '¾' }));
    await waitFor(async () => expect((await draftItems())[0]?.percentEaten).toBe(75));
    await userEvent.click(within(pct).getByRole('button', { name: /¾/ }));
    await waitFor(async () => expect((await draftItems())[0]).not.toHaveProperty('percentEaten'));
  });
});

describe('preparation rules (T12 AC11, T13 AC12)', () => {
  it('T13: a new food without preparation → Save refused with "Choose how custard was prepared" and focus on its chips', async () => {
    await openWith([baseItem()]);
    await userEvent.click(saveButton());
    expect(screen.getAllByText('Choose how custard was prepared').length).toBeGreaterThanOrEqual(1);
    await waitFor(() => expect(screen.getByRole('button', { name: 'As is' })).toHaveFocus());
    expect(await test.db.meals.count()).toBe(0);
    await userEvent.click(screen.getByRole('button', { name: 'Baked' }));
    expect(saveButton()).toBeEnabled();
  });

  it('T12: "Other" without text → "Describe the preparation"; with text → preparationOther stored', async () => {
    await openWith([baseItem()]);
    await userEvent.click(screen.getByRole('button', { name: 'Other' }));
    await userEvent.click(saveButton());
    expect(screen.getAllByText('Describe the preparation').length).toBeGreaterThanOrEqual(1);
    await userEvent.type(screen.getByRole('textbox', { name: 'Describe the preparation' }), 'Air-fried');
    await userEvent.click(saveButton());
    await waitFor(async () => expect(await test.db.meals.count()).toBe(1));
    expect((await test.db.meals.toArray())[0]?.items[0]).toMatchObject({
      preparation: 'other',
      preparationOther: 'Air-fried',
    });
  });
});

describe('quantity (AC13)', () => {
  it.each(['0', '-1', '10001', 'abc'])('"%s" → save refused with the inline amount message', async (text) => {
    await openWith([baseItem({ preparation: 'baked' })]);
    await userEvent.click(screen.getByRole('button', { name: /^Details for custard/ }));
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: text } });
    await userEvent.click(saveButton());
    expect(screen.getAllByText('Enter an amount above 0 and up to 10,000').length).toBeGreaterThanOrEqual(1);
    expect(await test.db.meals.count()).toBe(0);
  });
});

describe('protein placeholder (T15, AC14)', () => {
  it('shows "≈ 12 g from your saved food" and stores nothing; a typed 10 is stored', async () => {
    const food = await test.uow.run(
      ['foods', 'changes'],
      async () =>
        (await test.services.foods.resolveOrCreate('Egg bites', undefined, { unit: 'piece', isFluid: false })).food,
    );
    await test.repos.foods.put({ ...food, proteinGPerUnit: 6 });
    await openWith([
      baseItem({ foodId: food.id, foodName: 'Egg bites', unit: 'piece', quantity: 2, preparation: 'baked' }),
    ]);
    await userEvent.click(screen.getByRole('button', { name: /^Details for Egg bites/ }));
    await userEvent.click(screen.getByRole('button', { name: /More details/ }));
    expect(screen.getByLabelText('Protein (g)')).toHaveAttribute('placeholder', '≈ 12 g from your saved food');
    expect(screen.getByLabelText('Protein (g)')).toHaveValue('');
    await userEvent.click(saveButton());
    await waitFor(async () => expect(await test.db.meals.count()).toBe(1));
    expect((await test.db.meals.toArray())[0]?.items[0]).not.toHaveProperty('proteinG');
  });

  it('a typed value overrides', async () => {
    await openWith([baseItem({ preparation: 'baked' })]);
    await userEvent.click(screen.getByRole('button', { name: /^Details for custard/ }));
    await userEvent.click(screen.getByRole('button', { name: /More details/ }));
    await userEvent.type(screen.getByLabelText('Protein (g)'), '10');
    await userEvent.click(saveButton());
    await waitFor(async () => expect(await test.db.meals.count()).toBe(1));
    expect((await test.db.meals.toArray())[0]?.items[0]?.proteinG).toBe(10);
  });
});
