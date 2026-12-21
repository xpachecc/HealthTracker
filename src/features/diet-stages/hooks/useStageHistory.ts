import { useLiveQuery } from 'dexie-react-hooks';
import { useServices } from '../../../app/providers';
import type { DietStageEntry } from '../../../domain/schemas/diet-stage-entry';

/** Live stage history, oldest first (tombstones excluded); `undefined` while loading. */
export function useStageHistory(): DietStageEntry[] | undefined {
  const { repos } = useServices();
  return useLiveQuery(() => repos.dietStages.listLive(), [repos.dietStages]);
}
