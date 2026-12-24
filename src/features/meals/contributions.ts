// `meals` module contributions (spec 004 §Technical Design; assembled in app/modules.ts).
import type { AddSheetRepeatContribution, AddSheetTile, TodayContribution } from '../../application/modules/types';
import type { UserTableName } from '../../domain/schemas/export-envelope';
import { MealsTimeline } from './components/MealsTimeline';
import { MealTallyTiles } from './components/MealTallyTiles';
import { RepeatChip } from './components/RepeatChip';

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

export const mealExportTables: UserTableName[] = ['foods', 'meals'];
