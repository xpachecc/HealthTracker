// Spec 004 E2: T28 UI part (AC33), T31 (AC36, AC37), AC35 rendering from a fixture, deleted food.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ServicesProvider } from '../../../app/providers';
import { foodEvidence, type EvidenceReaction } from '../../../domain/correlation/exposures';
import { SEED_FOODS } from '../../../domain/reference/seed-foods';
import { buildDietStageEntry } from '../../../test/factories/diet-stage-entry';
import { buildMeal, buildMealItem } from '../../../test/factories/meal';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { FixedClock } from '../../../test/utils/FixedClock';
import { renderApp } from '../../../test/utils/renderApp';
import { FoodEvidence } from './FoodEvidence';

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

async function eatMilk(times: number) {
  for (let i = 0; i < times; i++) {
    const at = new Date(Date.parse('2026-10-20T17:00:00.000Z') + i * 86_400_000).toISOString();
    await test.services.meals.logMeal({
      eatenAt: at,
      mealType: 'drink',
      items: [
        { foodId: seed('milk').id, foodName: 'Milk', preparation: 'as_is', quantity: 1, unit: 'cup', isFluid: true },
      ],
    });
  }
}

async function open(foodId: string) {
  renderApp(test, `/progress/foods/${foodId}`);
  return screen.findByRole('heading', { level: 1 });
}

describe('status chips (T28 UI part, AC33)', () => {
  it('a tap saves immediately with "Status set to Caution." and Undo restores the previous status', async () => {
    await open(seed('milk').id);
    const chips = screen.getByRole('group', { name: 'Your status' });
    expect(
      within(chips)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['✓ Tolerated', '◐ Caution', '⊘ Avoid for now', '○ Not tried yet']);
    await userEvent.click(within(chips).getByRole('button', { name: 'Caution' }));
    expect(await screen.findByText('Status set to Caution.')).toBeInTheDocument();
    expect(await test.repos.foods.get(seed('milk').id)).toMatchObject({
      tolerance: 'caution',
      toleranceUpdatedAt: '2026-10-24T17:40:00.000Z',
    });
    await waitFor(() =>
      expect(within(chips).getByRole('button', { name: 'Caution' })).toHaveAttribute('aria-pressed', 'true'),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect((await test.repos.foods.get(seed('milk').id))?.tolerance).toBe('not_tried'));
    expect(await test.repos.foods.get(seed('milk').id)).not.toHaveProperty('toleranceUpdatedAt');
  });

  it('shows category and the typical stage', async () => {
    await open(seed('milk').id);
    expect(screen.getByText('Category: Dairy · Usually introduced at: ③ Full liquid')).toBeInTheDocument();
  });
});

describe('evidence copy (T31, AC36, AC37)', () => {
  it('n < 3 → "Only 2 times logged — too few to see a pattern."; caveat visible', async () => {
    await eatMilk(2);
    await open(seed('milk').id);
    expect(await screen.findByText('Only 2 times logged — too few to see a pattern.')).toBeInTheDocument();
    expect(screen.getByText('Eaten 2 times · last Oct 21')).toBeInTheDocument();
    expect(screen.getByText('Symptoms linked to it: 0 of 2 times')).toBeInTheDocument();
    expect(screen.getByText(/These are observations from your own entries, not medical advice/)).toBeInTheDocument();
    expect(screen.queryByText(/%/)).not.toBeInTheDocument();
  });

  it('n ≥ 3 and Not tried → "You\'ve logged this 3 times. Set a status if you\'d like."; gone once a status is set', async () => {
    await eatMilk(3);
    await open(seed('milk').id);
    expect(await screen.findByText("You've logged this 3 times. Set a status if you'd like.")).toBeInTheDocument();
    expect(screen.queryByText(/too few/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Tolerated' }));
    await waitFor(() => expect(screen.queryByText(/Set a status/)).not.toBeInTheDocument());
    expect(screen.getByText(/These are observations from your own entries/)).toBeInTheDocument();
  });

  it('never eaten: "Not eaten yet", too-few line and caveat', async () => {
    await open(seed('milk').id);
    expect(await screen.findByText('Not eaten yet')).toBeInTheDocument();
    expect(screen.getByText('Only 0 times logged — too few to see a pattern.')).toBeInTheDocument();
  });
});

describe('linked reactions from the database (spec 004 AC35, closed with spec 012 AC7)', () => {
  it('lists explicitly linked symptoms; not-food-related ones never count', async () => {
    await eatMilk(2);
    const [first] = await test.repos.meals.listByFood(seed('milk').id);
    test.clock.set('2026-10-20T18:00:00.000Z');
    await test.services.reactions.logReaction({
      observedAt: '2026-10-20T18:00:00.000Z',
      mealIds: [first?.id ?? ''],
      notFoodRelated: false,
      symptoms: [{ code: 'lower_gi.bloating', severity: 3 }],
    });
    test.clock.set('2026-10-21T18:00:00.000Z');
    await test.services.reactions.logReaction({
      observedAt: '2026-10-21T18:00:00.000Z',
      mealIds: [],
      notFoodRelated: true,
      symptoms: [{ code: 'lower_gi.gas', severity: 2 }],
    });
    test.clock.set('2026-10-24T17:40:00.000Z');
    await open(seed('milk').id);
    expect(await screen.findByText('Symptoms linked to it: 1 of 2 times')).toBeInTheDocument();
    expect(screen.getByText('Bloating · 3/10 · Oct 20')).toBeInTheDocument();
    expect(screen.queryByText(/Gas/)).not.toBeInTheDocument();
  });
});

describe('AC35 rendering from the fixture', () => {
  it('"Eaten 9 times", "2 of 9 times" with the linked reactions listed, By stage; not-food-related not counted', () => {
    const FOOD = '9a3e5c1d-2b4f-4c6a-8e7d-0f1a2b3c4d5e';
    const mealId = (i: number) => `10000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
    const meals = Array.from({ length: 10 }, (_, i) =>
      buildMeal({
        id: mealId(i),
        eatenAt: `2026-10-${String(i + 10).padStart(2, '0')}T17:00:00.000Z`,
        localDate: `2026-10-${String(i + 10).padStart(2, '0')}`,
        items: [buildMealItem({ id: mealId(100 + i), foodId: FOOD, ...(i === 9 ? { percentEaten: 0 } : {}) })],
      }),
    );
    const reactions: EvidenceReaction[] = [
      { id: 'r1', mealIds: [mealId(2)], notFoodRelated: false },
      { id: 'r2', mealIds: [mealId(5)], notFoodRelated: false },
      { id: 'r3', mealIds: [], notFoodRelated: true },
    ];
    const stages = [
      buildDietStageEntry({
        id: mealId(901),
        stageCode: 'pureed',
        startedAt: '2026-10-01T05:00:00.000Z',
        endedAt: '2026-10-15T05:00:00.000Z',
        direction: 'start',
      }),
      buildDietStageEntry({
        id: mealId(902),
        stageCode: 'soft',
        startedAt: '2026-10-15T05:00:00.000Z',
        direction: 'advance',
      }),
    ];
    const evidence = foodEvidence(FOOD, meals, reactions, stages);
    const views = new Map([
      ['r1', { id: 'r1', symptom: 'Bloating', severity: 3, observedAt: '2026-10-12T19:00:00.000Z' }],
      ['r2', { id: 'r2', symptom: 'Gas', severity: 2, observedAt: '2026-10-15T19:00:00.000Z' }],
    ]);
    render(
      <ServicesProvider services={test}>
        <MemoryRouter>
          <FoodEvidence evidence={evidence} reactions={views} tolerance="not_tried" />
        </MemoryRouter>
      </ServicesProvider>,
    );
    expect(screen.getByText('Eaten 9 times · last Oct 18')).toBeInTheDocument();
    expect(screen.getByText('Symptoms linked to it: 2 of 9 times')).toBeInTheDocument();
    expect(screen.getByText('Gas · 2/10 · Oct 15')).toBeInTheDocument();
    expect(screen.getByText('Bloating · 3/10 · Oct 12')).toBeInTheDocument();
    expect(screen.getByText('④ Pureed · 5× · symptoms after 1')).toBeInTheDocument();
    expect(screen.getByText('⑤ Soft foods · 4× · symptoms after 1')).toBeInTheDocument();
    expect(screen.getByText(/These are observations from your own entries/)).toBeInTheDocument();
    expect(screen.queryByText(/%/)).not.toBeInTheDocument();
  });
});

describe('deleted food (B13)', () => {
  it('shows "This food was deleted" and no status chips', async () => {
    await test.repos.foods.softDelete(seed('popcorn').id);
    await open(seed('popcorn').id);
    expect(screen.getByText('This food was deleted')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Your status' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument();
  });
});
