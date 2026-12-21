// Spec 005 D2: T1 (AC1), T3 (AC3), T6 (AC6), T7 (AC7), T9 (AC9), `?meal=` (AC8), save → Today snackbar (AC10), AC2 cards.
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

async function standardMeals() {
  await meal('breakfast', '2026-10-24T13:30:00.000Z', 'breakfast', ['Oatmeal', 'Applesauce']);
  await meal('drink', '2026-10-24T16:15:00.000Z', 'drink', ['Water']);
  await meal('lunch', '2026-10-24T17:40:00.000Z', 'lunch', ['Chicken broth', 'Raw apple']);
}

/** Seeds a draft with a symptom and severity (the symptom chips arrive with 005-D4) and continues it. */
async function openWithSymptom(extra: Partial<ReactionFormState> = {}, path = '/log/reaction/new') {
  const state: ReactionFormState = {
    observedAt: NOW,
    mealIds: [],
    notFoodRelated: false,
    symptoms: [{ code: 'lower_gi.bloating' }],
    severity: 4,
    perSymptomSeverity: false,
    vomitCount: 1,
    ...extra,
  };
  await test.repos.drafts.put(NEW_REACTION_DRAFT_ID, state);
  const view = renderApp(test, path);
  await userEvent.click(await screen.findByRole('button', { name: 'Continue' }));
  return view;
}

const save = () => screen.getByRole('button', { name: 'Save' });
const mealBox = (name: RegExp) => screen.getByRole('checkbox', { name });

describe('defaults and Save reasons (T1, T7)', () => {
  it('T1: When defaults to Now; Save disabled with "Choose a symptom"', async () => {
    renderApp(test, '/log/reaction/new');
    expect(await screen.findByRole('heading', { level: 1, name: 'Log symptom' })).toBeInTheDocument();
    const when = screen.getByRole('group', { name: 'When' });
    expect(within(when).getByText('Now · 1:55 PM')).toBeInTheDocument();
    for (const chip of ['Now', '30 min ago', '1 h ago', 'Earlier…'])
      expect(within(when).getByRole('button', { name: chip })).toBeInTheDocument();
    expect(save()).toBeDisabled();
    expect(screen.getByText('Choose a symptom')).toBeInTheDocument();
  });

  it('T7: with a symptom and severity but no link → "Choose a meal or \'Not food-related\'"; a meal enables Save', async () => {
    await standardMeals();
    await openWithSymptom();
    expect(save()).toBeDisabled();
    expect(screen.getByText("Choose a meal or 'Not food-related'")).toBeInTheDocument();
    await userEvent.click(mealBox(/Lunch/));
    expect(save()).toBeEnabled();
  });

  it('T7: a missing severity keeps "Choose a symptom"', async () => {
    await openWithSymptom({ severity: undefined, notFoodRelated: true });
    expect(save()).toBeDisabled();
    expect(screen.getByText('Choose a symptom')).toBeInTheDocument();
  });
});

describe('meal suggestions (AC2, T3, T6, T9)', () => {
  it('AC2: cards newest first with time, relative age and items; none pre-selected', async () => {
    await standardMeals();
    await meal('later', '2026-10-24T19:30:00.000Z', 'snack', ['Toast']); // after observedAt: never listed
    renderApp(test, '/log/reaction/new');
    const boxes = await screen.findAllByRole('checkbox');
    expect(boxes.map((box) => box.closest('label')?.textContent)).toEqual([
      'Lunch · 12:40 PM · 1 h 15 min agoChicken broth, Raw apple',
      'Drink · 11:15 AM · 2 h 40 min agoWater',
      'Breakfast · 8:30 AM · 5 h 25 min agoOatmeal, Applesauce',
    ]);
    for (const box of boxes) expect(box).not.toBeChecked();
  });

  it('T3: changing When recomputes the list; a selected meal now outside stays selected and is marked', async () => {
    await standardMeals();
    await meal('snack', '2026-10-24T18:30:00.000Z', 'snack', ['Crackers']);
    renderApp(test, '/log/reaction/new');
    await userEvent.click(await screen.findByRole('checkbox', { name: /Snack/ }));
    await userEvent.click(screen.getByRole('button', { name: '1 h ago' }));
    await waitFor(() => expect(screen.getByText('outside the usual window')).toBeInTheDocument());
    expect(mealBox(/Snack/)).toBeChecked();
    expect(mealBox(/Lunch · 12:40 PM · 15 min ago/)).not.toBeChecked();
    expect(screen.getAllByRole('checkbox')).toHaveLength(4);
  });

  it('T6: Not food-related clears meals and vice versa; no "Not sure" anywhere', async () => {
    await standardMeals();
    await openWithSymptom();
    await userEvent.click(mealBox(/Lunch/));
    await userEvent.click(mealBox(/Drink/));
    const chip = screen.getByRole('button', { name: 'Not food-related' });
    await userEvent.click(chip);
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    for (const box of screen.getAllByRole('checkbox')) expect(box).not.toBeChecked();
    await userEvent.click(mealBox(/Breakfast/));
    expect(chip).toHaveAttribute('aria-pressed', 'false');
    expect(document.body.textContent).not.toMatch(/not sure/i);
  });

  it('T9: no meals in the window → empty line with Earlier meal… and Not food-related', async () => {
    await meal('old', '2026-10-23T12:00:00.000Z', 'dinner', ['Rice']);
    renderApp(test, '/log/reaction/new');
    expect(await screen.findByText('No meals logged in the last 6 hours.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Earlier meal…' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Not food-related' })).toBeInTheDocument();
    expect(screen.queryAllByRole('checkbox')).toEqual([]);
    expect(document.body.textContent).not.toMatch(/not sure/i);
  });

  it('the empty line follows the linking window setting', async () => {
    await test.services.settings.update({ reactionWindowMinutes: 720 });
    renderApp(test, '/log/reaction/new');
    expect(await screen.findByText('No meals logged in the last 12 hours.')).toBeInTheDocument();
  });

  it('AC8: ?meal=<id> pre-selects that meal even outside the window; unknown ids are ignored', async () => {
    await meal('old', '2026-10-23T12:00:00.000Z', 'dinner', ['Rice']);
    renderApp(test, `/log/reaction/new?meal=${ids.old}`);
    const box = await screen.findByRole('checkbox', { name: /Dinner/ });
    expect(box).toBeChecked();
    expect(screen.getByText('outside the usual window')).toBeInTheDocument();
    cleanup();
    renderApp(test, `/log/reaction/new?meal=${crypto.randomUUID()}`);
    expect(await screen.findByText('No meals logged in the last 6 hours.')).toBeInTheDocument();
  });
});

describe('save (AC5, AC10)', () => {
  it('saves the selected meals and lands on Today with "Symptom saved."', async () => {
    await standardMeals();
    const { router } = await openWithSymptom();
    await userEvent.click(mealBox(/Lunch/));
    await userEvent.click(mealBox(/Drink/));
    await userEvent.click(save());
    expect(await screen.findByText('Symptom saved.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/today');
    const [reaction] = await test.repos.reactions.all();
    expect(reaction).toMatchObject({
      mealIds: [ids.lunch, ids.drink],
      notFoodRelated: false,
      symptomCode: 'lower_gi.bloating',
      severity: 4,
      onsetMinutes: 75,
    });
    expect(await test.db.drafts.get(NEW_REACTION_DRAFT_ID)).toBeUndefined();
  });

  it('a red flag suppresses the snackbar (the notice shows instead)', async () => {
    await openWithSymptom({ symptoms: [{ code: 'pain_site.bleeding' }], notFoodRelated: true });
    await userEvent.click(save());
    await screen.findByRole('heading', { level: 1, name: 'Today' });
    expect(screen.queryByText('Symptom saved.')).toBeNull();
    expect(await test.repos.alerts.listUnreadRedFlags()).toHaveLength(1);
  });

  it('a meal after the symptom time shows the inline reason and keeps the draft', async () => {
    // The later meal can only be chosen through a restored draft: it is never suggested.
    await meal('later', '2026-10-24T19:30:00.000Z', 'snack', ['Toast']);
    await openWithSymptom({ mealIds: [ids.later ?? ''] });
    await userEvent.click(save());
    expect(await screen.findByRole('alert')).toHaveTextContent('That meal is after the symptom time');
    expect(await test.repos.reactions.all()).toEqual([]);
  });
});
