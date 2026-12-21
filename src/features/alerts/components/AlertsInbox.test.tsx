// Spec 004 D8: inbox grouping and filter, mark all read, detail with the stored stage snapshot, opening marks read,
// Today card.
import { cleanup, screen, waitFor, within } from '@testing-library/react';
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
  await test.services.dietStages.setInitialStage('full_liquid', '2026-10-20');
  await test.services.profile.update({ allergies: [], intolerances: ['lactose'], preferences: [] });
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

async function logApple(eatenAt = '2026-10-24T17:00:00.000Z') {
  const f = seed('apple_raw');
  return test.services.meals.logMeal({
    eatenAt,
    mealType: 'snack',
    items: [{ foodId: f.id, foodName: f.name, preparation: 'raw', quantity: 1, unit: 'piece', isFluid: false }],
  });
}

describe('inbox', () => {
  it('Unread by default, grouped under Stage notes; All includes read notes; Mark all as read', async () => {
    const first = await logApple('2026-10-23T17:00:00.000Z');
    await logApple();
    await test.services.alerts.markRead(first.alerts[0]?.id ?? '');
    renderApp(test, '/alerts', [], { liveRegion: true });
    expect(await screen.findByRole('heading', { level: 1, name: 'Notes & prompts' })).toBeInTheDocument();
    const group = await screen.findByRole('region', { name: 'Stage notes' });
    expect(within(group).getAllByRole('link')).toHaveLength(1);
    expect(within(group).getByRole('link')).toHaveTextContent('12:40 PM · Not typical for the Full liquid stage.');
    expect(screen.queryByRole('region', { name: 'Care prompts' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'All' }));
    expect(within(screen.getByRole('region', { name: 'Stage notes' })).getAllByRole('link')).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: 'Mark all as read' }));
    await waitFor(async () => expect(await test.repos.alerts.listUnread()).toEqual([]));
    expect(screen.getByRole('radio', { name: 'Unread (0)' })).toBeInTheDocument();
  });

  it('empty unread list shows a calm line', async () => {
    renderApp(test, '/alerts', [], { liveRegion: true });
    expect(await screen.findByText('Nothing new here.')).toBeInTheDocument();
  });
});

describe('detail', () => {
  it('shows the stored message, "Basic note", the stage snapshot and a link to the meal; opening marks it read', async () => {
    const { meal, alerts } = await logApple();
    // A later stage change never rewrites the note (AC27): the snapshot stays Full liquid.
    test.clock.advance(60_000);
    await test.services.dietStages.changeStage('regular', '2026-10-24');
    const alert = alerts[0];
    renderApp(test, `/alerts/${alert?.id}`, [], { liveRegion: true });
    expect(
      await screen.findByText(
        'Not typical for the Full liquid stage. Apple, raw with skin is usually introduced at Regular.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Basic note')).toBeInTheDocument();
    expect(screen.getByText('Stage at the time: ③ Full liquid')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View meal' })).toHaveAttribute('href', `/log/meal/${meal.id}`);
    await waitFor(async () => expect((await test.repos.alerts.get(alert?.id ?? ''))?.status).toBe('read'));
    expect((await test.repos.alerts.get(alert?.id ?? ''))?.readAt).toBe('2026-10-24T17:41:00.000Z');
  });

  it('a constraint note has no stage line', async () => {
    const f = seed('milk');
    const { alerts } = await test.services.meals.logMeal({
      eatenAt: '2026-10-24T17:00:00.000Z',
      mealType: 'drink',
      items: [{ foodId: f.id, foodName: f.name, preparation: 'as_is', quantity: 1, unit: 'cup', isFluid: true }],
    });
    renderApp(test, `/alerts/${alerts[0]?.id}`, [], { liveRegion: true });
    expect(await screen.findByText('You listed lactose as an intolerance.')).toBeInTheDocument();
    expect(screen.queryByText(/Stage at the time/)).not.toBeInTheDocument();
  });
});

describe('Today card', () => {
  it('"2 notes to look at" with View while unread notes exist', async () => {
    await logApple('2026-10-24T15:00:00.000Z');
    await logApple();
    renderApp(test, '/today', [], { liveRegion: true });
    expect(await screen.findByText(/2 notes to look at/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View' })).toHaveAttribute('href', '/alerts');
    await test.services.alerts.markAllRead();
    await waitFor(() => expect(screen.queryByText(/notes to look at/)).not.toBeInTheDocument());
  });
});
