// Meal routes (spec 004 §UX notes), contributed by the `meals` module (app/modules.ts). Routes carry only ids and the
// `type`/`repeat` parameters — never entry content.
import type { RouteContribution } from '../../application/modules/types';

export const mealRoutes: RouteContribution[] = [
  {
    path: '/log/meal/new',
    fullScreen: true,
    load: async () => ({ default: (await import('./components/MealFormScreens')).NewMealScreen }),
  },
  { path: '/log/meal/:mealId', load: async () => ({ default: (await import('./components/MealDetail')).MealDetail }) },
  {
    path: '/log/meal/:mealId/edit',
    fullScreen: true,
    load: async () => ({ default: (await import('./components/MealFormScreens')).EditMealScreen }),
  },
];
