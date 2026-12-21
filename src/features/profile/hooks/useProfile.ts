import { useLiveQuery } from 'dexie-react-hooks';
import { useServices } from '../../../app/providers';
import type { PatientProfile } from '../../../domain/schemas/patient-profile';

/** Live profile: `undefined` while loading, `null` when no profile row exists yet. */
export function useProfile(): PatientProfile | null | undefined {
  const { repos } = useServices();
  return useLiveQuery(async () => (await repos.profile.get()) ?? null, [repos.profile]);
}
