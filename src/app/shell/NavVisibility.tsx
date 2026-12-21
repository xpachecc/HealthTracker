import type { ReactNode } from 'react';
import { useMatches } from 'react-router-dom';

export interface RouteHandle {
  /** Full-screen form route (`/log/*`, `/setup/*`, `/welcome`): the bottom nav is hidden. */
  fullScreen?: boolean;
}

export function useIsFullScreenRoute(): boolean {
  return useMatches().some((match) => (match.handle as RouteHandle | undefined)?.fullScreen === true);
}

/** Renders its children (the bottom nav) except on full-screen routes (AC22). */
export function NavVisibility({ children }: { children: ReactNode }) {
  return useIsFullScreenRoute() ? null : <>{children}</>;
}
