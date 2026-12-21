// Foods routes (spec 004 §UX notes), contributed by the `meals` module. Only ids in URLs.
import type { RouteContribution } from '../../application/modules/types';

export const foodRoutes: RouteContribution[] = [
  { path: '/progress/foods', load: async () => ({ default: (await import('./components/FoodsList')).FoodsList }) },
  {
    path: '/progress/foods/:foodId',
    load: async () => ({ default: (await import('./components/FoodDetail')).FoodDetail }),
  },
  {
    path: '/progress/foods/:foodId/edit',
    fullScreen: true,
    load: async () => ({ default: (await import('./components/FoodEdit')).FoodEdit }),
  },
];
