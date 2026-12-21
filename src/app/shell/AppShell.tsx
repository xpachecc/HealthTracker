import { Suspense, type ReactNode } from 'react';
import { Outlet } from 'react-router-dom';
import { NavVisibility, useIsFullScreenRoute } from './NavVisibility';

/** Layout for every route: the screen in <main>, plus the bottom nav outside full-screen routes. */
export function AppShell({ nav }: { nav?: ReactNode }) {
  const fullScreen = useIsFullScreenRoute();
  return (
    <div className={fullScreen || !nav ? 'app-shell' : 'app-shell app-shell--with-nav'}>
      <main className="app-main">
        <Suspense fallback={null}>
          <Outlet />
        </Suspense>
      </main>
      {nav && <NavVisibility>{nav}</NavVisibility>}
    </div>
  );
}
