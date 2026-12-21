// Spec 005 T39 service part (AC39) and T37 service part (AC37): the linking window changes which meals are suggested
// only — stored `mealIds` and food evidence (explicit links, D18) never change; a deleted linked meal is ignored by
// evidence while the reaction keeps the link.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { foodEvidence } from '../../domain/correlation/exposures';
import { FixedClock } from '../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';

const NOW = '2026-10-24T19:00:00.000Z';
let test: TestServices;
let breakfast: string;
let lunch: string;
let foodId: string;

beforeEach(async () => {
  test = await createTestServices({ clock: new FixedClock(NOW, 'America/Chicago') });
  const logMeal = async (eatenAt: string, mealType: 'breakfast' | 'lunch') =>
    (
      await test.services.meals.logMeal({
        eatenAt,
        mealType,
        items: [{ foodName: 'Toast', preparation: 'baked', quantity: 1, unit: 'piece', isFluid: false }],
      })
    ).meal;
  const early = await logMeal('2026-10-24T11:30:00.000Z', 'breakfast'); // 7 h 30 min before NOW
  breakfast = early.id;
  lunch = (await logMeal('2026-10-24T17:40:00.000Z', 'lunch')).id;
  foodId = early.foodIds[0] ?? '';
});

afterEach(async () => {
  await test.dispose();
});

const evidence = async () =>
  foodEvidence(foodId, await test.repos.meals.all(), await test.repos.reactions.all({ includeDeleted: true }), []);

describe('linking window setting (T39 service part)', () => {
  it('changes suggestions only; stored mealIds and evidence are unchanged', async () => {
    const { reactions } = await test.services.reactions.logReaction({
      observedAt: NOW,
      mealIds: [breakfast],
      notFoodRelated: false,
      symptoms: [{ code: 'lower_gi.bloating', severity: 4 }],
    });
    const before = await evidence();
    expect((await test.repos.meals.listSuggestions(NOW, 360)).map((m) => m.id)).toEqual([lunch]);

    await test.services.settings.update({ reactionWindowMinutes: 480 });
    const { reactionWindowMinutes } = await test.services.settings.get();
    expect((await test.repos.meals.listSuggestions(NOW, reactionWindowMinutes)).map((m) => m.id)).toEqual([
      lunch,
      breakfast,
    ]);
    expect((await test.repos.reactions.get(reactions[0]?.id ?? ''))?.mealIds).toEqual([breakfast]);
    expect(await evidence()).toEqual(before);

    await test.services.settings.update({ reactionWindowMinutes: 240 });
    expect((await test.repos.reactions.get(reactions[0]?.id ?? ''))?.mealIds).toEqual([breakfast]);
    expect(await evidence()).toEqual(before);
    expect(before.linked).toEqual([{ mealId: breakfast, reactionIds: [reactions[0]?.id] }]);
  });

  it('timing alone never links: a reaction inside a meal window but linked elsewhere does not count for it', async () => {
    await test.services.reactions.logReaction({
      observedAt: NOW,
      mealIds: [breakfast],
      notFoodRelated: false,
      symptoms: [{ code: 'lower_gi.gas', severity: 4 }],
    });
    const result = await evidence();
    expect(result.linked.map((l) => l.mealId)).toEqual([breakfast]);
  });
});

describe('deleted linked meal (T37 service part)', () => {
  it('evidence drops the deleted meal; the reaction keeps its mealIds', async () => {
    const { reactions } = await test.services.reactions.logReaction({
      observedAt: NOW,
      mealIds: [lunch, breakfast],
      notFoodRelated: false,
      symptoms: [{ code: 'lower_gi.cramping', severity: 5 }],
    });
    await test.services.meals.deleteMeal(lunch);
    expect((await test.repos.reactions.get(reactions[0]?.id ?? ''))?.mealIds).toEqual([lunch, breakfast]);
    const result = await evidence();
    expect(result.n).toBe(1);
    expect(result.linked).toEqual([{ mealId: breakfast, reactionIds: [reactions[0]?.id] }]);
  });
});
