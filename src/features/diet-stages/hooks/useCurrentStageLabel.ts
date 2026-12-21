import { stageShortLabel } from '../components/stage-labels';
import { useCurrentStage } from './useCurrentStage';

/** Display label of the current stage (e.g. "⑤ Soft foods"), or `undefined` while loading or when none is set. */
export function useCurrentStageLabel(): string | undefined {
  const current = useCurrentStage();
  return current ? stageShortLabel(current.stageCode) : undefined;
}
