import type { DietStageEntry } from '../../../domain/schemas/diet-stage-entry';
import { useStageHistory } from './useStageHistory';

/** The open entry: `undefined` while loading, `null` when no stage is set yet. */
export function useCurrentStage(): DietStageEntry | null | undefined {
  const history = useStageHistory();
  if (history === undefined) return undefined;
  return history.find((entry) => entry.endedAt === undefined) ?? null;
}
