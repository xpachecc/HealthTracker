// Route table (spec 001 §Behavior): shell routes + lazy route contributions of enabled modules, guarded by the
// first-run guard, inside the app shell. Routes never carry entry content (UX §4.2).
import { lazy, type ComponentType, type ReactNode } from 'react';
import { Navigate, createBrowserRouter, type RouteObject } from 'react-router-dom';
import type { ModuleDefinition, RouteContribution } from '../application/modules/types';
import { About, MoreScreen, Preferences } from '../features/settings';
import { ErrorFallback } from './ErrorBoundary';
import { AppShell } from './shell/AppShell';
import { FirstRunGuard } from './shell/FirstRunGuard';
import { ModuleRouteGate } from './shell/ModuleRouteGate';
import { JournalScreen } from './shell/JournalScreen';
import type { RouteHandle } from './shell/NavVisibility';
import { ProgressRedirect, ProgressScreen } from './shell/ProgressScreen';
import { TodayScreen } from './shell/TodayScreen';

export interface RouteOptions {
  /**
   * Module definitions whose release flag is on. Their `routes` are registered once, lazily loaded, and gated by
   * runtime enablement (ModuleRouteGate) — flag-off modules must not be passed (AC38).
   */
  modules: ModuleDefinition[];
  /** The bottom nav element (hidden on full-screen routes). */
  nav?: ReactNode;
  /** The theme button and avatar in the header (hidden on full-screen routes). */
  headerTools?: ReactNode;
}

const lazyCache = new WeakMap<RouteContribution['load'], ComponentType>();

function lazyScreen(load: RouteContribution['load']): ComponentType {
  let component = lazyCache.get(load);
  if (!component) {
    component = lazy(async () => {
      const loaded = await load();
      return { default: loaded.default as ComponentType };
    });
    lazyCache.set(load, component);
  }
  return component;
}

function moduleRoute(module: ModuleDefinition, route: RouteContribution): RouteObject {
  const Screen = lazyScreen(route.load);
  const handle: RouteHandle = { fullScreen: route.fullScreen === true };
  return {
    path: route.path,
    element: (
      <ModuleRouteGate moduleId={module.id}>
        <Screen />
      </ModuleRouteGate>
    ),
    handle,
  };
}

export function createRoutes({ modules, nav, headerTools }: RouteOptions): RouteObject[] {
  return [
    {
      element: (
        <FirstRunGuard>
          <AppShell nav={nav} headerTools={headerTools} />
        </FirstRunGuard>
      ),
      // Render errors inside routes are caught by the router; show the same calm fallback as the top-level boundary.
      errorElement: <ErrorFallback onReload={() => window.location.reload()} />,
      children: [
        { path: '/', element: <Navigate to="/today" replace /> },
        { path: '/today', element: <TodayScreen /> },
        { path: '/journal', element: <JournalScreen /> },
        { path: '/journal/:date', element: <JournalScreen /> },
        { path: '/progress', element: <ProgressRedirect /> },
        { path: '/progress/:segment', element: <ProgressScreen /> },
        { path: '/more', element: <MoreScreen /> },
        { path: '/more/preferences', element: <Preferences /> },
        { path: '/more/about', element: <About /> },
        ...modules.flatMap((module) => (module.routes ?? []).map((route) => moduleRoute(module, route))),
        { path: '*', element: <Navigate to="/today" replace /> },
      ],
    },
  ];
}

export function createAppRouter(options: RouteOptions) {
  // basename = the public path ('/' or '/HealthTracker/' on GitHub Pages), without the trailing slash.
  return createBrowserRouter(createRoutes(options), { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' });
}
