import { Suspense, type ReactNode } from 'react';
import { Outlet } from 'react-router-dom';
import { NavVisibility, useIsFullScreenRoute } from './NavVisibility';

/** Content is centred, at most 560 px wide (UX §3.3). */
const MAIN = 'mx-auto max-w-content px-(--gutter) pt-4 pb-6';
/** Leaves room for the fixed bottom nav. */
const MAIN_WITH_NAV =
  'mx-auto max-w-content px-(--gutter) pt-4 pb-[calc(var(--nav-height)+2rem+env(safe-area-inset-bottom,0px))]';

/** Layout for every route: the screen in <main>, plus the bottom nav outside full-screen routes. */
export function AppShell({ nav }: { nav?: ReactNode }) {
  const fullScreen = useIsFullScreenRoute();
  return (
    <div className="min-h-dvh">
      <main className={fullScreen || !nav ? MAIN : MAIN_WITH_NAV}>
        <Suspense fallback={null}>
          <Outlet />
        </Suspense>
      </main>
      {nav && <NavVisibility>{nav}</NavVisibility>}
    </div>
  );
}
