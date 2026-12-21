// Profile routes (spec 002 UX §6.12), contributed by the core module (app/modules.ts).
import type { RouteContribution } from '../../application/modules/types';

export const profileRoutes: RouteContribution[] = [
  // A form with a sticky Save bar: full-screen like other form routes, so the bar isn't under the bottom nav.
  { path: '/more/profile', fullScreen: true, load: async () => ({ default: (await import('./components/ProfileForm')).ProfileScreen }) },
  { path: '/more/care-team', load: async () => ({ default: (await import('./components/CareTeamList')).CareTeamList }) },
];
