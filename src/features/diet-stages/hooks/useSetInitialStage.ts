import { useCallback } from 'react';
import { useServices } from '../../../app/providers';
import { StageCodeSchema } from '../../../domain/schemas/diet-stage-entry';

/** Creates the first stage entry (`DietStageService.setInitialStage`, spec 003 AC4). Used by 002's `/setup/stage`. */
export type SetInitialStage = (code: string, since: string) => Promise<void>;

export function useSetInitialStage(): SetInitialStage {
  const { services } = useServices();
  return useCallback(
    async (code: string, since: string) => {
      await services.dietStages.setInitialStage(StageCodeSchema.parse(code), since);
    },
    [services.dietStages],
  );
}
