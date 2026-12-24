import { useEffect, useMemo } from 'react';
import { RouterProvider } from 'react-router-dom';
import { useTheme } from '../features/settings';
import { LiveRegionProvider } from '../ui/LiveRegion';
import { ErrorBoundary } from './ErrorBoundary';
import { ServicesProvider, useServices } from './providers';
import { createAppRouter } from './router';
import type { StaleTabState } from '../db/version-change';
import type { AppServices } from './services';
import { HeaderTools } from './shell/HeaderTools';
import { StaleTabNotice } from './shell/StaleTabNotice';
import { BottomNavContainer } from './shell/BottomNavContainer';

function AppRouter() {
  useTheme();
  const { modules, env } = useServices();
  // Built once: routes of every flag-on module are registered and gated at runtime (ModuleRouteGate), so enabling or
  // disabling a module never rebuilds the router or leaks the previous one's history listener.
  const router = useMemo(
    () =>
      createAppRouter({
        modules: modules.all().filter((module) => module.releaseFlag === undefined || env.flags(module.releaseFlag)),
        nav: <BottomNavContainer />,
        headerTools: <HeaderTools />,
      }),
    [modules, env],
  );
  useEffect(() => () => router.dispose(), [router]);
  return <RouterProvider router={router} />;
}

export function App({ services, staleTab }: { services: AppServices; staleTab?: StaleTabState }) {
  return (
    <ErrorBoundary onError={() => services.env.log?.({ event: 'render_failed' })}>
      <ServicesProvider services={services}>
        <LiveRegionProvider>
          <AppRouter />
          {staleTab && <StaleTabNotice state={staleTab} onReload={() => window.location.reload()} />}
        </LiveRegionProvider>
      </ServicesProvider>
    </ErrorBoundary>
  );
}
