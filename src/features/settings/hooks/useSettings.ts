import { useLiveQuery } from 'dexie-react-hooks';
import { useServices } from '../../../app/providers';
import type { Settings } from '../../../domain/schemas/settings';

/** Live settings (re-renders after every change); undefined while loading. */
export function useSettings(): Settings | undefined {
  const { repos } = useServices();
  return useLiveQuery(() => repos.settings.get(), [repos.settings]);
}
