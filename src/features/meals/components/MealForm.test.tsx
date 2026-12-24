// Spec 004 meal form shell: T2 (AC1), T10 (AC9 title/type), T7 (AC6), AC44 (draft offer), T36 (AC45), SR announcement.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NEW_MEAL_DRAFT_ID, type MealFormState } from '../hooks/useMealDraft';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { FixedClock } from '../../../test/utils/FixedClock';
import { renderApp } from '../../../test/utils/renderApp';

let test: TestServices;

beforeEach(async () => {
  // 12:40 PM in Chicago.
  test = await createTestServices({ clock: new FixedClock('2026-10-24T17:40:00.000Z', 'America/Chicago') });
  await test.services.profile.completeOnboarding();
});

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await test.modules.refresh();
  await test.dispose();
});

const draftWith = (items: MealFormState['items'], extra: Partial<MealFormState> = {}): MealFormState => ({
  eatenAt: '2026-10-24T17:38:00.000Z',
  mealType: 'lunch',
  mealTypeTouched: false,
  drinkMode: false,
  items,
  ...extra,
});
const custard = {
  id: crypto.randomUUID(),
  foodName: 'custard',
  preparation: 'baked' as const,
  quantity: 1,
  unit: 'cup' as const,
  isFluid: false,
};

async function open(path = '/log/meal/new') {
  const view = renderApp(test, path, [], { liveRegion: true });
  await screen.findByRole('heading', { level: 1 });
  return view;
}

describe('defaults (T2, AC1)', () => {
  it('time = now ("Now · 12:40 PM"), type Lunch, Save disabled with "Add at least one food"', async () => {
    await open();
    expect(screen.getByRole('heading', { level: 1, name: 'Log meal' })).toBeInTheDocument();
    expect(screen.getByText('Now · 12:40 PM')).toBeInTheDocument();
    expect(screen.getByLabelText('Meal type')).toHaveValue('lunch');
    expect(screen.getByRole('button', { name: 'Save meal' })).toBeDisabled();
    expect(screen.getByText('Add at least one food')).toBeInTheDocument();
  });

  it('re-defaults the type when the time changes until the type is picked', async () => {
    await open();
    await userEvent.click(screen.getByRole('button', { name: '1 h ago' }));
    expect(screen.getByLabelText('Meal type')).toHaveValue('lunch');
    await userEvent.click(screen.getByRole('button', { name: 'Earlier…' }));
    fireEvent.change(screen.getByLabelText('Date and time'), { target: { value: '2026-10-24T17:10' } });
    expect(screen.getByLabelText('Meal type')).toHaveValue('dinner');
    await userEvent.selectOptions(screen.getByLabelText('Meal type'), 'snack');
    await userEvent.click(screen.getByRole('button', { name: '1 h ago' }));
    expect(screen.getByLabelText('Meal type')).toHaveValue('snack');
  });
});

describe('a time in the future (B2)', () => {
  it('says so and keeps Save off until the time is changed', async () => {
    await test.repos.drafts.put(NEW_MEAL_DRAFT_ID, draftWith([custard]));
    await open();
    await userEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    await userEvent.click(screen.getByRole('button', { name: 'Earlier…' }));
    fireEvent.change(screen.getByLabelText('Date and time'), { target: { value: '2026-10-24T17:10' } });
    expect(screen.getByText('Time must not be in the future.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save meal (1 item)' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Now' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save meal (1 item)' }));
    await waitFor(async () => expect(await test.db.meals.count()).toBe(1));
  });
});

describe('drink mode (T10, AC9)', () => {
  it('?type=drink → title "Log drink", type Drink', async () => {
    await open('/log/meal/new?type=drink');
    expect(screen.getByRole('heading', { level: 1, name: 'Log drink' })).toBeInTheDocument();
    expect(screen.getByLabelText('Meal type')).toHaveValue('drink');
  });
});

describe('draft (AC44, T7 / AC6)', () => {
  it('offers "Continue your meal from 12:38 PM?"; Continue restores the items and Save logs them', async () => {
    await test.repos.drafts.put(NEW_MEAL_DRAFT_ID, draftWith([custard], { notes: 'small bowl' }));
    test.clock.set('2026-10-24T17:38:00.000Z');
    await test.repos.drafts.put(NEW_MEAL_DRAFT_ID, draftWith([custard], { notes: 'small bowl' }));
    test.clock.set('2026-10-24T17:40:00.000Z');
    const { router } = await open();
    expect(await screen.findByText('Continue your meal from 12:38 PM?')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText('custard')).toBeInTheDocument();
    expect(screen.getByLabelText('Notes (optional)')).toHaveValue('small bowl');
    await userEvent.click(screen.getByRole('button', { name: 'Save meal (1 item)' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/today'));
    const meals = await test.db.meals.toArray();
    expect(meals).toHaveLength(1);
    expect(meals[0]).toMatchObject({ mealType: 'lunch', notes: 'small bowl', eatenAt: '2026-10-24T17:38:00.000Z' });
    expect(await test.db.drafts.get(NEW_MEAL_DRAFT_ID)).toBeUndefined();
    await waitFor(() => expect(screen.getByTestId('live-region')).toHaveTextContent('Lunch saved.'));
  });

  it('Start new discards the draft', async () => {
    await test.repos.drafts.put(NEW_MEAL_DRAFT_ID, draftWith([custard]));
    await open();
    await userEvent.click(await screen.findByRole('button', { name: 'Start new' }));
    await waitFor(async () => expect(await test.db.drafts.get(NEW_MEAL_DRAFT_ID)).toBeUndefined());
    expect(screen.queryByText('custard')).not.toBeInTheDocument();
  });

  it('T7: Cancel → Discard deletes the draft and no Food is created for the typed name', async () => {
    await test.repos.drafts.put(NEW_MEAL_DRAFT_ID, draftWith([custard]));
    const { router } = await open();
    await userEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    const sheet = await screen.findByRole('dialog', { name: 'Keep this as a draft?' });
    await userEvent.click(within(sheet).getByRole('button', { name: 'Discard' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/today'));
    expect(await test.db.drafts.get(NEW_MEAL_DRAFT_ID)).toBeUndefined();
    expect(await test.repos.foods.findLiveByKey('custard', '')).toBeUndefined();
    expect(await test.db.foods.count()).toBe(0);
  });

  it('Cancel → Keep draft leaves the draft', async () => {
    await test.repos.drafts.put(NEW_MEAL_DRAFT_ID, draftWith([custard]));
    await open();
    await userEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Keep draft' }));
    expect((await test.db.drafts.get(NEW_MEAL_DRAFT_ID))?.data).toMatchObject({ items: [{ foodName: 'custard' }] });
  });
});

describe('save failure (T36, AC45)', () => {
  it('keeps the form and the draft, shows the calm banner, logs nothing', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => undefined),
    );
    vi.spyOn(test.services.meals, 'logMeal').mockRejectedValue(
      Object.assign(new Error('Storage is full'), { name: 'StorageFullError' }),
    );
    await test.repos.drafts.put(NEW_MEAL_DRAFT_ID, draftWith([{ ...custard, foodName: 'Secret soup' }]));
    const { router } = await open();
    await userEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save meal (1 item)' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't save just now. Your meal is kept as a draft — try Save again. Reason: StorageFullError",
    );
    expect(router.state.location.pathname).toBe('/log/meal/new');
    expect(screen.getByText('Secret soup')).toBeInTheDocument();
    await waitFor(async () =>
      expect((await test.db.drafts.get(NEW_MEAL_DRAFT_ID))?.data).toMatchObject({
        items: [{ foodName: 'Secret soup' }],
      }),
    );
    for (const spy of spies)
      for (const call of spy.mock.calls) expect(JSON.stringify(call)).not.toContain('Secret soup');
  });
});

describe('item validation before save (AC11/AC12 reason in the Save bar)', () => {
  it('refuses Save and shows the first item problem as the reason', async () => {
    await test.repos.drafts.put(NEW_MEAL_DRAFT_ID, draftWith([{ ...custard, preparation: undefined }]));
    await open();
    await userEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save meal (1 item)' }));
    expect(screen.getAllByText('Choose how custard was prepared').length).toBeGreaterThanOrEqual(1);
    expect(await test.db.meals.count()).toBe(0);
  });
});
