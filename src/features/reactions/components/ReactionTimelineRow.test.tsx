// Spec 005 D6: T38 (AC38 row copy), group edit (AC34), delete + Undo (AC36), meal ⋯ "Log symptom after this" (AC8),
// meal detail section, "Meal deleted" (T37 UI part, AC37).
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ReactionDraft } from '../../../application/reactions/reaction-service';
import type { MealType } from '../../../domain/schemas/meal';
import { buildMealItem } from '../../../test/factories/meal';
import { FixedClock } from '../../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';

const NOW = '2026-10-24T18:55:00.000Z'; // 1:55 PM Chicago
let test: TestServices;
let lunch: string;
let drink: string;

beforeEach(async () => {
  test = await createTestServices({ clock: new FixedClock(NOW, 'America/Chicago') });
  await test.services.profile.completeOnboarding();
  lunch = await meal('2026-10-24T17:40:00.000Z', 'lunch');
  drink = await meal('2026-10-24T16:15:00.000Z', 'drink');
});

afterEach(async () => {
  cleanup();
  await test.dispose();
});

async function meal(eatenAt: string, mealType: MealType): Promise<string> {
  const saved = await test.repos.meals.put({
    id: crypto.randomUUID(),
    eatenAt,
    mealType,
    items: [buildMealItem({ id: crypto.randomUUID(), foodName: 'Broth' })],
  });
  return saved.id;
}

const log = (overrides: Partial<ReactionDraft>) =>
  test.services.reactions.logReaction({
    observedAt: NOW,
    mealIds: [lunch],
    notFoodRelated: false,
    symptoms: [{ code: 'lower_gi.bloating', severity: 4 }],
    ...overrides,
  });

async function todayRows() {
  renderApp(test, '/today');
  const section = await screen.findByRole('region', { name: 'Symptoms today' });
  await waitFor(() => expect(within(section).getAllByRole('listitem').length).toBeGreaterThan(0));
  return section;
}

describe('timeline rows (T38, AC38)', () => {
  it('linked, not food-related and grouped rows', async () => {
    await log({});
    await log({
      observedAt: '2026-10-24T18:00:00.000Z',
      mealIds: [],
      notFoodRelated: true,
      symptoms: [{ code: 'systemic.fatigue', severity: 3 }],
    });
    await log({
      observedAt: '2026-10-24T18:30:00.000Z',
      mealIds: [drink, lunch],
      symptoms: [
        { code: 'lower_gi.gas', severity: 4 },
        { code: 'lower_gi.bloating', severity: 4 },
      ],
    });
    const section = await todayRows();
    await waitFor(() => expect(within(section).getAllByRole('link')).toHaveLength(3));
    expect(
      within(section)
        .getAllByRole('link')
        .map((link) => link.querySelector('[data-slot="entry-title"]')?.textContent),
    ).toEqual([
      'Bloating · 4/10 · after Lunch',
      'Bloating, Gas · 4/10 · after Lunch, Drink',
      'Tired · 3/10 · not food-related',
    ]);
  });

  it('T37 UI: a deleted linked meal reads "Meal deleted"', async () => {
    await log({});
    await test.repos.meals.softDelete(lunch);
    const section = await todayRows();
    expect(within(section).getByText('Bloating · 4/10 · Meal deleted')).toBeInTheDocument();
  });
});

describe('edit and delete (AC34, AC36, AC37)', () => {
  it('the row opens the whole group in the form; Save changes updates every member', async () => {
    const { reactions } = await log({
      symptoms: [
        { code: 'lower_gi.bloating', severity: 4 },
        { code: 'lower_gi.gas', severity: 4 },
      ],
    });
    const { router } = renderApp(test, `/log/reaction/${reactions[1]?.id}`);
    await screen.findByRole('heading', { level: 1, name: 'Edit symptom' });
    expect(screen.getByRole('button', { name: /Bloating/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /^(✓ )?Gas/ })).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByRole('checkbox', { name: /Lunch/ })).toBeChecked();
    const strength = screen.getByRole('radiogroup', { name: 'How strong?' });
    expect(within(strength).getByRole('radio', { name: '4, moderate' })).toBeChecked();
    await userEvent.click(within(strength).getByRole('radio', { name: '6, moderate' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Symptom saved.');
    expect(router.state.location.pathname).toBe('/today');
    expect((await test.repos.reactions.all()).map((r) => r.severity)).toEqual([6, 6]);
  });

  it('T37 UI: editing an entry whose meal was deleted shows "Meal deleted" and keeps the link', async () => {
    const { reactions } = await log({});
    await test.repos.meals.softDelete(lunch);
    renderApp(test, `/log/reaction/${reactions[0]?.id}`);
    const linked = await screen.findByRole('region', { name: 'Linked meals' });
    expect(within(linked).getByText('Meal deleted')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Symptom saved.');
    expect((await test.repos.reactions.all())[0]?.mealIds).toEqual([lunch]);
  });

  it('⋯ Delete removes the entry with an Undo snackbar "Symptom deleted."; Undo restores it', async () => {
    await log({});
    const section = await todayRows();
    await userEvent.click(within(section).getByRole('button', { name: 'Actions for Bloating' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Symptom deleted.')).toBeInTheDocument();
    await waitFor(async () => expect(await test.repos.reactions.all()).toEqual([]));
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect(await test.repos.reactions.all()).toHaveLength(1));
    await waitFor(() => expect(within(section).getByText('Bloating · 4/10 · after Lunch')).toBeInTheDocument());
  });
});

describe('meal integration (AC8)', () => {
  it('meal ⋯ "Log symptom after this" opens the form with the meal pre-selected', async () => {
    const { router } = renderApp(test, '/today');
    await userEvent.click(await screen.findByRole('button', { name: 'Actions for lunch' }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Log symptom after this' }),
    );
    await screen.findByRole('heading', { level: 1, name: 'Log symptom' });
    expect(router.state.location.pathname + router.state.location.search).toBe(`/log/reaction/new?meal=${lunch}`);
    expect(await screen.findByRole('checkbox', { name: /Lunch/ })).toBeChecked();
  });

  it('meal detail lists "Symptoms logged after this meal" and offers the button', async () => {
    await log({ symptoms: [{ code: 'lower_gi.cramping', severity: 5 }] });
    renderApp(test, `/log/meal/${lunch}`);
    const section = await screen.findByRole('region', { name: 'Symptoms logged after this meal' });
    await within(section).findByRole('link', { name: 'Cramping · 5/10 · after Lunch' });
    expect(within(section).getByRole('link', { name: 'Log symptom after this' })).toHaveAttribute(
      'href',
      `/log/reaction/new?meal=${lunch}`,
    );
  });
});
