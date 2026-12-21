// Reaction routes (spec 005 §UX notes), contributed by the `reactions` module (app/modules.ts). Routes carry only ids
// (`?meal=<mealId>`) — never entry content.
import type { RouteContribution } from '../../application/modules/types';

export const reactionRoutes: RouteContribution[] = [
  {
    path: '/log/reaction/new',
    fullScreen: true,
    load: async () => ({ default: (await import('./components/NewReactionScreen')).NewReactionScreen }),
  },
  {
    path: '/log/reaction/:reactionId',
    fullScreen: true,
    load: async () => ({ default: (await import('./components/EditReactionScreen')).EditReactionScreen }),
  },
];
