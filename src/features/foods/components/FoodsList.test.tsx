// Spec 004 T27 (AC32): Foods list inclusion rule, filters, sorts, built-in and hidden toggles.
// Spec 012 A2 (AC1–AC5): "Eaten N · symptoms after M", "Not eaten yet", too-few label, symptoms sort, caveat.
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SEED_FOODS } from '../../../domain/reference/seed-foods';
import { buildFood } from '../../../test/factories/food';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { FixedClock } from '../../../test/utils/FixedClock';
import { renderApp } from '../../../test/utils/renderApp';
import { selectFoods } from '../hooks/useFoodsList';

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

async function eat(name: string, at: string, foodId?: string, percentEaten?: number) {
  test.clock.set(at);
  const { meal } = await test.services.meals.logMeal({
    eatenAt: at,
    mealType: 'snack',
    items: [
      {
        foodId,
        foodName: name,
        preparation: 'as_is',
        quantity: 1,
        unit: 'cup',
        isFluid: false,
        ...(percentEaten === undefined ? {} : { percentEaten }),
      },
    ],
  });
  return meal.id;
}

async function symptomAfter(mealIds: string[], at: string) {
  test.clock.set(at);
  await test.services.reactions.logReaction({
    observedAt: at,
    mealIds,
    notFoodRelated: mealIds.length === 0,
    symptoms: [{ code: 'lower_gi.bloating', severity: 3 }],
  });
}

async function setup() {
  await eat('Custard', '2026-10-20T17:00:00.000Z'); // user-created, eaten once
  await eat('Water', '2026-10-22T17:00:00.000Z', seed('water').id); // seed, eaten
  await eat('Water', '2026-10-23T17:00:00.000Z', seed('water').id);
  await eat('Pie', '2026-10-21T17:00:00.000Z'); // user-created, will be hidden
  await test.services.foods.setTolerance(seed('milk').id, 'avoid'); // seed, never eaten, status set
  const pie = await test.repos.foods.findLiveByKey('pie', '');
  await test.services.foods.hide(pie?.id ?? '');
  test.clock.set('2026-10-24T17:40:00.000Z');
}

const rows = () =>
  within(screen.getByRole('list', { name: 'Foods' }))
    .getAllByRole('link')
    .map((link) => link.querySelector('[data-slot="entry-title"]')?.textContent);

async function open() {
  renderApp(test, '/progress/foods');
  await screen.findByRole('heading', { level: 1, name: 'Progress' });
}

describe('Foods list (T27, AC32)', () => {
  it('lists user-created, eaten or status-set foods; unused seeds and hidden foods only via the toggles', async () => {
    await setup();
    await open();
    await waitFor(() => expect(rows()).toEqual(['Water', 'Custard', 'Milk']));
    await userEvent.click(screen.getByLabelText('Show hidden foods'));
    await waitFor(() => expect(rows()).toEqual(['Water', 'Pie', 'Custard', 'Milk']));
    await userEvent.click(screen.getByLabelText('Include built-in foods'));
    await waitFor(() => expect(rows()).toHaveLength(54));
  });

  it('rows show status (icon + word), "Eaten N · symptoms after M" and "Last eaten <date>"', async () => {
    await setup();
    await open();
    const water = await screen.findByRole('link', { name: /Water/ });
    expect(water).toHaveTextContent('○ Not tried');
    expect(water).toHaveTextContent('Eaten 2 · symptoms after 0');
    expect(water).toHaveTextContent('Last eaten Oct 23');
    expect(screen.getByRole('link', { name: /Milk/ })).toHaveTextContent('⊘ Avoid for now');
    expect(screen.getByRole('link', { name: /Milk/ })).toHaveTextContent('Not eaten yet');
    expect(water).toHaveAttribute('href', `/progress/foods/${seed('water').id}`);
  });

  it('filter chips All / Tolerated / Caution / Avoid for now / Not tried', async () => {
    await setup();
    await open();
    const filters = await screen.findByRole('group', { name: 'Show' });
    expect(
      within(filters)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['✓All', 'Tolerated', 'Caution', 'Avoid for now', 'Not tried']);
    await userEvent.click(within(filters).getByRole('button', { name: 'Avoid for now' }));
    await waitFor(() => expect(rows()).toEqual(['Milk']));
    await userEvent.click(within(filters).getByRole('button', { name: 'Tolerated' }));
    expect(await screen.findByText('No foods match this filter.')).toBeInTheDocument();
    await userEvent.click(within(filters).getByRole('button', { name: 'Not tried' }));
    await waitFor(() => expect(rows()).toEqual(['Water', 'Custard']));
  });

  it('sort options: Recently eaten (default) · Most eaten · A–Z · Status · Most symptoms after', async () => {
    await setup();
    await open();
    const sort = await screen.findByLabelText('Sort');
    expect(
      within(sort)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Recently eaten', 'Most eaten', 'A–Z', 'Status', 'Most symptoms after']);
    expect(sort).toHaveValue('recent');
  });

  it('sorts: Recently eaten · Most eaten · A–Z · Status', async () => {
    await setup();
    await open();
    await waitFor(() => expect(rows()).toEqual(['Water', 'Custard', 'Milk']));
    await userEvent.selectOptions(screen.getByLabelText('Sort'), 'Most eaten');
    await waitFor(() => expect(rows()).toEqual(['Water', 'Custard', 'Milk']));
    await userEvent.selectOptions(screen.getByLabelText('Sort'), 'A–Z');
    await waitFor(() => expect(rows()).toEqual(['Custard', 'Milk', 'Water']));
    await userEvent.selectOptions(screen.getByLabelText('Sort'), 'Status');
    await waitFor(() => expect(rows()).toEqual(['Milk', 'Custard', 'Water']));
  });

  it('empty state when nothing qualifies', async () => {
    await open();
    expect(
      await screen.findByText('Foods you log will appear here so you can keep track of how each one sits with you.'),
    ).toBeInTheDocument();
  });
});

describe('Food & symptom summary on the list (spec 012)', () => {
  it('AC1/AC5: counts linked symptoms per exposure; N < 3 adds the too-few label; updates live', async () => {
    const m1 = await eat('Custard', '2026-10-20T17:00:00.000Z');
    await eat('Custard', '2026-10-21T17:00:00.000Z');
    await eat('Custard', '2026-10-22T17:00:00.000Z');
    const t1 = await eat('Toast', '2026-10-23T12:00:00.000Z');
    await symptomAfter([m1], '2026-10-20T18:00:00.000Z');
    await symptomAfter([m1], '2026-10-20T19:00:00.000Z'); // second symptom on the same meal: still 1
    await symptomAfter([], '2026-10-22T18:00:00.000Z'); // not food-related: never counts
    test.clock.set('2026-10-24T17:40:00.000Z');
    await open();
    const custard = await screen.findByRole('link', { name: /Custard/ });
    await waitFor(() => expect(custard).toHaveTextContent('Eaten 3 · symptoms after 1'));
    expect(custard).not.toHaveTextContent('too few to see a pattern');
    const toast = screen.getByRole('link', { name: /Toast/ });
    expect(toast).toHaveTextContent('Eaten 1 · symptoms after 0 · too few to see a pattern');

    await symptomAfter([t1], '2026-10-23T13:00:00.000Z');
    await waitFor(() =>
      expect(screen.getByRole('link', { name: /Toast/ })).toHaveTextContent('Eaten 1 · symptoms after 1'),
    );
  });

  it('AC2: a food with no exposures (only eaten at 0 %, or status set but never eaten) shows "Not eaten yet"', async () => {
    await eat('Jelly', '2026-10-20T17:00:00.000Z', undefined, 0);
    await test.services.foods.setTolerance(seed('milk').id, 'avoid');
    await open();
    const jelly = await screen.findByRole('link', { name: /Jelly/ });
    expect(jelly).toHaveTextContent('Not eaten yet');
    expect(jelly).not.toHaveTextContent('too few');
    expect(screen.getByRole('link', { name: /Milk/ })).toHaveTextContent('Not eaten yet');
  });

  it('AC3: "Most symptoms after" sorts by M desc, then N desc, then A–Z', async () => {
    const a = await eat('Apple', '2026-10-20T08:00:00.000Z');
    const b1 = await eat('Bread', '2026-10-20T09:00:00.000Z');
    const b2 = await eat('Bread', '2026-10-20T10:00:00.000Z');
    await eat('Corn', '2026-10-20T11:00:00.000Z');
    await eat('Corn', '2026-10-20T12:00:00.000Z');
    await eat('Dates', '2026-10-20T13:00:00.000Z');
    await eat('Egg', '2026-10-20T14:00:00.000Z');
    await symptomAfter([a], '2026-10-20T08:30:00.000Z');
    await symptomAfter([b1, b2], '2026-10-20T10:30:00.000Z');
    test.clock.set('2026-10-24T17:40:00.000Z');
    await open();
    await userEvent.selectOptions(await screen.findByLabelText('Sort'), 'Most symptoms after');
    await waitFor(() => expect(rows()).toEqual(['Bread', 'Apple', 'Corn', 'Dates', 'Egg']));
  });

  it('AC4: the observation caveat shows only when a listed food has M > 0', async () => {
    const m = await eat('Custard', '2026-10-20T17:00:00.000Z');
    await open();
    await screen.findByRole('link', { name: /Custard/ });
    expect(screen.queryByText(/These are observations from your own entries/)).toBeNull();
    await symptomAfter([m], '2026-10-20T18:00:00.000Z');
    expect(
      await screen.findByText(
        'These are observations from your own entries, not medical advice. Small numbers can be misleading — worth discussing with your care team.',
      ),
    ).toBeInTheDocument();
  });
});

describe('selectFoods (pure)', () => {
  it('Most eaten orders by useCount; deleted foods never appear', () => {
    const a = buildFood({ id: '00000000-0000-4000-8000-000000000001', name: 'A', nameKey: 'a', useCount: 1 });
    const b = buildFood({ id: '00000000-0000-4000-8000-000000000002', name: 'B', nameKey: 'b', useCount: 5 });
    const c = buildFood({
      id: '00000000-0000-4000-8000-000000000003',
      name: 'C',
      nameKey: 'c',
      useCount: 9,
      deletedAt: '2026-10-01T00:00:00.000Z',
    });
    const opts = { filter: 'all' as const, sort: 'most' as const, showHidden: true, includeBuiltIn: true };
    expect(selectFoods([a, b, c], opts).map((f) => f.name)).toEqual(['B', 'A']);
  });
});
