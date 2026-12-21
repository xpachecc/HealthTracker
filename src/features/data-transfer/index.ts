// Public surface of the data-transfer feature (only import this feature through this file).
import type { MoreRowContribution, RouteContribution } from '../../application/modules/types';
import type { TodayContribution } from '../../application/modules/types';
import { MoreDataRow } from './components/MoreDataRow';
import { RestoredSnackbar } from './components/RestoreRunner';

export { WelcomeRestoreLink } from './components/WelcomeRestoreLink';

export { dataTransferStrings } from './strings';

/** `/more/data` (spec 007; UX §6.12). Restore preview and delete confirm are sheets on this route, not new routes. */
export const dataTransferRoutes: RouteContribution[] = [
  { path: '/more/data', load: async () => ({ default: (await import('./components/DataScreen')).DataScreen }) },
];

/** More → "Your data" (between AI notes and About). */
export const dataTransferMoreRows: MoreRowContribution[] = [
  { id: 'data', order: 80, labelKey: 'more.data', path: '/more/data', component: MoreDataRow },
];

/** Today: "Restored. N meals, …" after a successful restore (spec 007 AC26). */
export const dataTransferTodayContributions: TodayContribution[] = [
  { id: 'restored', order: 95, slot: 'today-cards', component: RestoredSnackbar },
];
