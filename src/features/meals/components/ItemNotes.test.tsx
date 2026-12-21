// Spec 004 inline notes: AC16 (exact text, Save enabled), AC19 (NPO), AC20 (unknown → meta line), AC21 (no stage →
// header prompt, constraint note still shown), T19 RTL part (AC18: removing the item removes its note), AC22, AC23.
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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

async function open() {
  const view = renderApp(test, '/log/meal/new', [], { liveRegion: true });
  await screen.findByRole('heading', { level: 1, name: 'Log meal' });
  return view;
}

async function addBySearch(name: string) {
  const search = screen.getByLabelText('Search or add a food');
  await userEvent.type(search, name);
  await userEvent.click(
    await within(screen.getByRole('list', { name: 'Matching foods' })).findByRole('button', { name }),
  );
}

const row = (food: string) =>
  screen.getByRole('button', { name: (name) => name.startsWith(`Details for ${food} `) }).closest('li') as HTMLElement;

describe('stage notes', () => {
  it('AC16: Full liquid + "Apple, raw with skin" → exact inline note; Save stays enabled; SR announcement', async () => {
    await test.services.dietStages.setInitialStage('full_liquid', '2026-10-20');
    await open();
    await addBySearch('Apple, raw with skin');
    expect(
      await within(row('Apple, raw with skin')).findByText(
        "Not typical for the Full liquid stage. Apple, raw with skin is usually introduced at Regular. You can still save — it's kept as a note.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save meal (1 item)' })).toBeEnabled();
    await waitFor(() =>
      expect(screen.getByTestId('live-region')).toHaveTextContent(
        'Note: not typical for the Full liquid stage. You can still save.',
      ),
    );
  });

  it('AC19: NPO → "Not typical for the NPO (nothing by mouth) stage. You can still save — it\'s kept as a note." for water', async () => {
    await test.services.dietStages.setInitialStage('npo', '2026-10-20');
    await open();
    await addBySearch('Water');
    expect(
      await within(row('Water')).findByText(
        "Not typical for the NPO (nothing by mouth) stage. You can still save — it's kept as a note.",
      ),
    ).toBeInTheDocument();
  });

  it('AC20: unknown typical stage → only the meta line with a link to edit the food', async () => {
    await test.services.dietStages.setInitialStage('soft', '2026-10-20');
    await test.services.meals.logMeal({
      eatenAt: '2026-10-23T17:00:00.000Z',
      mealType: 'lunch',
      items: [{ foodName: 'Custard', preparation: 'baked', quantity: 1, unit: 'cup', isFluid: false }],
    });
    const custard = await test.repos.foods.findLiveByKey('custard', '');
    await open();
    await addBySearch('Custard');
    const r = row('Custard');
    expect(await within(r).findByText('No typical stage set for this food.')).toBeInTheDocument();
    expect(within(r).getByRole('link', { name: 'Edit food' })).toHaveAttribute(
      'href',
      `/progress/foods/${custard?.id}/edit`,
    );
    expect(within(r).queryByText(/Not typical/)).not.toBeInTheDocument();
  });

  it('AC21: no stage → header prompt and no stage note; a constraint note still shows (AC22)', async () => {
    await test.services.profile.update({ allergies: [], intolerances: ['lactose'], preferences: [] });
    await open();
    expect(await screen.findByRole('link', { name: 'Set your diet stage to get stage notes ▸' })).toHaveAttribute(
      'href',
      '/progress/stage',
    );
    await addBySearch('Milk');
    expect(
      await within(row('Milk')).findByText(
        "You listed lactose as an intolerance. You can still save — it's kept as a note.",
      ),
    ).toBeInTheDocument();
    expect(within(row('Milk')).queryByText(/Not typical/)).not.toBeInTheDocument();
  });

  it('notes recompute when the time moves into another stage', async () => {
    await test.services.dietStages.setInitialStage('pureed', '2026-10-10');
    await test.services.dietStages.changeStage('regular', '2026-10-24');
    await open();
    await addBySearch('Apple, raw with skin');
    expect(within(row('Apple, raw with skin')).queryByText(/Not typical/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Earlier…' }));
    fireEvent.change(screen.getByLabelText('Date and time'), { target: { value: '2026-10-20T12:00' } });
    expect(
      await within(row('Apple, raw with skin')).findByText(/Not typical for the Pureed stage/),
    ).toBeInTheDocument();
  });
});

describe('constraint notes and removal', () => {
  it('AC22 + AC16 grouped in one card: stage sentence, constraint sentence, then the suffix', async () => {
    await test.services.dietStages.setInitialStage('clear_liquid', '2026-10-20');
    await test.services.profile.update({ allergies: [], intolerances: ['lactose'], preferences: [] });
    await open();
    await addBySearch('Milk');
    expect(
      await within(row('Milk')).findByText(
        "Not typical for the Clear liquid stage. Milk is usually introduced at Full liquid. You listed lactose as an intolerance. You can still save — it's kept as a note.",
      ),
    ).toBeInTheDocument();
  });

  it('AC23: preference vegetarian + Chicken, pureed; allergy peanuts + typed "Peanut butter toast"', async () => {
    await test.services.profile.update({ allergies: ['peanuts'], intolerances: [], preferences: ['vegetarian'] });
    await open();
    await addBySearch('Chicken, pureed');
    expect(
      await within(row('Chicken, pureed')).findByText(/You listed vegetarian as a preference\./),
    ).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Search or add a food'), 'Peanut butter toast');
    await userEvent.click(screen.getByRole('button', { name: '+ Add “Peanut butter toast” as a new food' }));
    expect(
      await within(row('Peanut butter toast')).findByText(/You listed peanuts as an allergy\./),
    ).toBeInTheDocument();
  });

  it('T19 / AC18: removing the item removes its note and saving creates no alert', async () => {
    await test.services.dietStages.setInitialStage('full_liquid', '2026-10-20');
    await open();
    await addBySearch('Apple, raw with skin');
    await addBySearch('Milk');
    await within(row('Apple, raw with skin')).findByText(/Not typical/);
    await userEvent.click(screen.getByRole('button', { name: 'Remove Apple, raw with skin' }));
    expect(screen.queryByText(/Not typical/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save meal (1 item)' }));
    await waitFor(async () => expect(await test.db.meals.count()).toBe(1));
    expect(await test.db.alerts.count()).toBe(0);
  });
});
