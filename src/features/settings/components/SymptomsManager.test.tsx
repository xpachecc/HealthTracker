// Spec 005 D7: T16 UI part (AC16 — rename, hide/unhide, delete only if unused, hidden labels stay on past entries) and
// T39 UI part (AC39 — linking window options, default 6 h, applies to suggestions).
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildMealItem } from '../../../test/factories/meal';
import { FixedClock } from '../../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';

const NOW = '2026-10-24T18:55:00.000Z';
let test: TestServices;

beforeEach(async () => {
  test = await createTestServices({ clock: new FixedClock(NOW, 'America/Chicago') });
  await test.services.profile.completeOnboarding();
});

afterEach(async () => {
  cleanup();
  await test.dispose();
});

async function gurgling() {
  const created = await test.services.customSymptoms.create('Gurgling', 'lower_gi');
  if (created.kind !== 'created') throw new Error(created.kind);
  return created;
}

describe('/more/symptoms (T16, AC16)', () => {
  it('is reachable from More', async () => {
    const { router } = renderApp(test, '/more');
    await userEvent.click(await screen.findByRole('link', { name: 'Your symptoms list' }));
    await screen.findByRole('heading', { level: 1, name: 'Your symptoms list' });
    expect(router.state.location.pathname).toBe('/more/symptoms');
  });

  it('hides and unhides a built-in symptom; hidden chips leave the form but past entries keep the label', async () => {
    await test.services.reactions.logReaction({
      observedAt: NOW,
      mealIds: [],
      notFoodRelated: true,
      symptoms: [{ code: 'lower_gi.gas', severity: 3 }],
    });
    renderApp(test, '/more/symptoms');
    await userEvent.click(await screen.findByRole('button', { name: 'Hide Gas' }));
    await waitFor(async () =>
      expect((await test.services.settings.get()).hiddenSymptomCodes).toEqual(['lower_gi.gas']),
    );
    expect(await screen.findByRole('button', { name: 'Show Gas' })).toHaveAttribute('aria-pressed', 'true');
    cleanup();

    renderApp(test, '/log/reaction/new');
    await screen.findByRole('button', { name: /Bloating/ });
    // The chips render before the live hidden-codes query resolves (empty list while loading): wait for it to settle.
    await waitFor(() => expect(screen.queryByRole('button', { name: /^(✓ )?Gas$/ })).toBeNull());
    cleanup();

    renderApp(test, '/today');
    expect(await screen.findByText('Gas · 3/10 · not food-related')).toBeInTheDocument();
    cleanup();

    renderApp(test, '/more/symptoms');
    await userEvent.click(await screen.findByRole('button', { name: 'Show Gas' }));
    await waitFor(async () => expect((await test.services.settings.get()).hiddenSymptomCodes).toEqual([]));
  });

  it('renames a custom symptom; the code stays and history shows the new name', async () => {
    const created = await gurgling();
    await test.services.reactions.logReaction({
      observedAt: NOW,
      mealIds: [],
      notFoodRelated: true,
      symptoms: [{ code: created.code, severity: 2 }],
    });
    renderApp(test, '/more/symptoms');
    await userEvent.click(await screen.findByRole('button', { name: 'Rename Gurgling' }));
    const input = screen.getByLabelText('New name');
    await userEvent.clear(input);
    await userEvent.type(input, 'Rumbling');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('button', { name: 'Rename Rumbling' })).toBeInTheDocument();
    expect((await test.repos.reactions.all())[0]?.symptomCode).toBe(created.code);
    cleanup();
    renderApp(test, '/today');
    expect(await screen.findByText('Rumbling · 2/10 · not food-related')).toBeInTheDocument();
  });

  it('a rename to a taken name is refused with a message', async () => {
    await gurgling();
    renderApp(test, '/more/symptoms');
    await userEvent.click(await screen.findByRole('button', { name: 'Rename Gurgling' }));
    const input = screen.getByLabelText('New name');
    await userEvent.clear(input);
    await userEvent.type(input, 'Bloating');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Another symptom already has this name.')).toBeInTheDocument();
  });

  it('deletes an unused custom symptom after confirming', async () => {
    await gurgling();
    renderApp(test, '/more/symptoms');
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Gurgling' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Delete Gurgling' })).toBeNull());
    expect(await test.repos.customSymptoms.all()).toEqual([]);
  });

  it('a used custom symptom (even by a deleted entry) stays, and Hide is offered', async () => {
    const created = await gurgling();
    const { reactions } = await test.services.reactions.logReaction({
      observedAt: NOW,
      mealIds: [],
      notFoodRelated: true,
      symptoms: [{ code: created.code, severity: 2 }],
    });
    await test.services.reactions.delete(reactions[0]?.id ?? '');
    renderApp(test, '/more/symptoms');
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Gurgling' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }));
    expect(
      await screen.findByText('This symptom is used in past entries, so it stays. You can hide it instead.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hide Gurgling' })).toBeInTheDocument();
    expect(await test.repos.customSymptoms.all()).toHaveLength(1);
  });
});

describe('linking window preference (T39 UI part, AC39)', () => {
  it('offers 4 h · 6 h · 8 h · 12 h with 6 h by default; a change applies to suggestions', async () => {
    await test.repos.meals.put({
      id: crypto.randomUUID(),
      eatenAt: '2026-10-24T11:00:00.000Z', // 7 h 55 min before NOW
      mealType: 'breakfast',
      items: [buildMealItem({ id: crypto.randomUUID() })],
    });
    renderApp(test, '/more/preferences');
    const group = await screen.findByRole('radiogroup', { name: 'Look back' });
    expect(
      within(group)
        .getAllByRole('radio')
        .map((r) => r.textContent?.replace(/^\W+/, '')),
    ).toEqual(['4 h', '6 h', '8 h', '12 h']);
    await waitFor(() =>
      expect(within(group).getByRole('radio', { name: '6 h' })).toHaveAttribute('aria-checked', 'true'),
    );
    await userEvent.click(within(group).getByRole('radio', { name: '8 h' }));
    await waitFor(async () => expect((await test.services.settings.get()).reactionWindowMinutes).toBe(480));
    cleanup();
    renderApp(test, '/log/reaction/new');
    expect(await screen.findByRole('checkbox', { name: /Breakfast/ })).toBeInTheDocument();
  });
});
