// Alerts routes (UX §4.2): `/alerts`, `/alerts/:alertId` — ids only in URLs.
import type { RouteContribution } from '../../application/modules/types';

export const alertRoutes: RouteContribution[] = [
  { path: '/alerts', load: async () => ({ default: (await import('./components/AlertsInbox')).AlertsInbox }) },
  { path: '/alerts/:alertId', load: async () => ({ default: (await import('./components/AlertDetail')).AlertDetail }) },
];
