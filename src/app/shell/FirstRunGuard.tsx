import { useLiveQuery } from 'dexie-react-hooks';
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { resumeSetupPath, SETUP_DONE_PATH } from '../../features/onboarding';
import { useServices } from '../providers';

const LOADING = 'loading' as const;

export function isFirstRunExempt(pathname: string): boolean {
  return pathname === '/welcome' || pathname.startsWith('/setup/');
}

/**
 * First-run routing (spec 001 AC21, spec 002 AC20, AC23):
 * - no profile → every route except `/welcome` and `/setup/*` goes to `/welcome`;
 * - profile without `onboardingCompletedAt` → other routes resume at step `meta.onboardingStep + 1`;
 * - setup complete → `/welcome` and `/setup/*` go to `/today`, except `/setup/done` (the completion screen;
 *   user decision 2026-10-24).
 */
export function FirstRunGuard({ children }: { children: ReactNode }) {
  const { repos } = useServices();
  const { pathname } = useLocation();
  const state = useLiveQuery(
    async () => ({ profile: (await repos.profile.get()) ?? null, step: (await repos.meta.get('onboardingStep')) ?? 0 }),
    [repos.profile, repos.meta],
    LOADING,
  );

  if (state === LOADING) return null;
  const { profile, step } = state;
  const exempt = isFirstRunExempt(pathname);
  if (profile?.onboardingCompletedAt !== undefined) {
    if (exempt && pathname !== SETUP_DONE_PATH) return <Navigate to="/today" replace />;
  } else if (!exempt) {
    return <Navigate to={profile === null ? '/welcome' : resumeSetupPath(step)} replace />;
  }
  return <>{children}</>;
}
