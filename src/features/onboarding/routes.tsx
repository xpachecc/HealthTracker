// First-run routes (spec 002 §Goals, UX §4.2). Registered through the core module (app/modules.ts); all full-screen.
import type { RouteContribution } from '../../application/modules/types';
import type { OnboardingStep } from '../../repositories/types';

/** Setup step paths in order: index 0 = step 1. */
export const SETUP_STEP_PATHS = [
  '/setup/surgery',
  '/setup/ostomy',
  '/setup/stage',
  '/setup/constraints',
  '/setup/care-team',
] as const;
export const SETUP_DONE_PATH = '/setup/done';
export const SETUP_STEP_COUNT = SETUP_STEP_PATHS.length;

/** Where an unfinished setup resumes: the step after the last completed one (AC20); step 5 done → step 5. */
export function resumeSetupPath(lastCompleted: OnboardingStep): string {
  return SETUP_STEP_PATHS[Math.min(lastCompleted, SETUP_STEP_COUNT - 1)] ?? SETUP_STEP_PATHS[0];
}

/** Previous screen for Back on step n (1-based): step 1 → /welcome. */
export function previousSetupPath(step: number): string {
  return step <= 1 ? '/welcome' : (SETUP_STEP_PATHS[step - 2] ?? '/welcome');
}

const screen =
  <K extends string>(load: () => Promise<Record<K, unknown>>, name: K): RouteContribution['load'] =>
  async () => ({ default: (await load())[name] });

export const onboardingRoutes: RouteContribution[] = [
  { path: '/welcome', fullScreen: true, load: screen(() => import('./components/Welcome'), 'Welcome') },
  { path: '/setup/surgery', fullScreen: true, load: screen(() => import('./components/SetupSurgery'), 'SetupSurgery') },
  { path: '/setup/ostomy', fullScreen: true, load: screen(() => import('./components/SetupOstomy'), 'SetupOstomy') },
  { path: '/setup/stage', fullScreen: true, load: screen(() => import('./components/SetupStage'), 'SetupStage') },
  { path: '/setup/constraints', fullScreen: true, load: screen(() => import('./components/SetupConstraints'), 'SetupConstraints') },
  { path: '/setup/care-team', fullScreen: true, load: screen(() => import('./components/SetupCareTeam'), 'SetupCareTeam') },
  { path: SETUP_DONE_PATH, fullScreen: true, load: screen(() => import('./components/SetupDone'), 'SetupDone') },
];
