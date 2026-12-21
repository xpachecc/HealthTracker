// Settings rows and routes contributed on behalf of the `reactions` module (spec 005 AC16; assembled in app/modules.ts).
import type { MoreRowContribution, RouteContribution } from '../../application/modules/types';

export const symptomsMoreRows: MoreRowContribution[] = [
  { id: 'symptoms', order: 50, labelKey: 'more.symptoms', path: '/more/symptoms' },
];

export const symptomsRoutes: RouteContribution[] = [
  {
    path: '/more/symptoms',
    load: async () => ({ default: (await import('./components/SymptomsManager')).SymptomsManager }),
  },
];
