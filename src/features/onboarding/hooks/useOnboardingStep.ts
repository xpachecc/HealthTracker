import { useLiveQuery } from 'dexie-react-hooks';
import { useServices } from '../../../app/providers';
import type { OnboardingStep } from '../../../repositories/types';

/** Last completed setup step (`meta.onboardingStep`, 0 when none); `undefined` while loading. */
export function useOnboardingStep(): OnboardingStep | undefined {
  const { repos } = useServices();
  return useLiveQuery(async () => (await repos.meta.get('onboardingStep')) ?? 0, [repos.meta]);
}
