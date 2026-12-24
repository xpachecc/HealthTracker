// `meals` module contributions (spec 004 §Technical Design; assembled in app/modules.ts).
import type { AddSheetRepeatContribution, AddSheetTile, JournalSource, TodayContribution } from '../../application/modules/types';
import type { UserTableName } from '../../domain/schemas/export-envelope';
import { JournalMealRow } from './components/MealTimelineRow';
import { MealsTimeline } from './components/MealsTimeline';
import { MealTallyTiles } from './components/MealTallyTiles';
import { RepeatChip } from './components/RepeatChip';
import { mealStrings as s } from './strings';

export const mealAddSheetTiles: AddSheetTile[] = [
  { id: 'meal', order: 1, labelKey: 'quickAdd.meal', icon: 'meal', open: (navigate) => navigate('/log/meal/new') },
  {
    id: 'drink',
    order: 2,
    labelKey: 'quickAdd.drink',
    icon: 'fluid',
    open: (navigate) => navigate('/log/meal/new?type=drink'),
  },
];

export const mealAddSheetRepeat: AddSheetRepeatContribution[] = [
  { id: 'repeat-meal', order: 1, component: RepeatChip },
];

/** Today: tally tiles first among the cards (UX §6.2), and the meal rows of the timeline. */
export const mealTodayContributions: TodayContribution[] = [
  { id: 'meal-tiles', order: 1, slot: 'today-cards', component: MealTallyTiles },
  { id: 'meal-timeline', order: 10, slot: 'today-timeline', component: MealsTimeline },
];

/** Journal days (spec 016): "3 meals", "2 drinks". */
export const mealJournalSources: JournalSource[] = [
  {
    id: 'meals',
    order: 10,
    dates: ({ repos }, limit) => repos.meals.newestLocalDates(limit),
    counts: async ({ repos }, date) => {
      const meals = await repos.meals.listByLocalDate(date);
      const drinks = meals.filter((meal) => meal.mealType === 'drink').length;
      return [
        ...(meals.length > drinks ? [s.journal.meals(meals.length - drinks)] : []),
        ...(drinks > 0 ? [s.journal.drinks(drinks)] : []),
      ];
    },
    entries: {
      load: async ({ repos }, date) =>
        (await repos.meals.listByLocalDate(date)).map((meal) => ({
          id: meal.id,
          at: meal.eatenAt,
          data: meal,
          deletedText: s.today.deleted(s.mealType[meal.mealType]),
        })),
      Row: JournalMealRow,
      remove: ({ meals }, id) => meals.deleteMeal(id),
      restore: ({ meals }, id) => meals.restoreMeal(id),
    },
  },
];

export const mealExportTables: UserTableName[] = ['foods', 'meals'];
