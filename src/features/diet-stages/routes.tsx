// Diet-stage routes (spec 003 §Technical Design), contributed by the `diet` module (app/modules.ts).
import type { RouteContribution } from '../../application/modules/types';

export const dietStageRoutes: RouteContribution[] = [
  { path: '/progress/stage', load: async () => ({ default: (await import('./components/StageScreen')).StageScreen }) },
  {
    path: '/progress/stage/change',
    fullScreen: true,
    load: async () => ({ default: (await import('./components/ChangeStageScreen')).ChangeStageScreen }),
  },
  {
    path: '/progress/stage/entry/:entryId',
    fullScreen: true,
    load: async () => ({ default: (await import('./components/StageEntryEdit')).StageEntryEdit }),
  },
  { path: '/more/stages', load: async () => ({ default: (await import('./components/StageGuide')).StageGuide }) },
];
