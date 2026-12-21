// Renders the real route table (guard, shell, module routes) at `path` in a memory router, for flow tests.
import { render } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import type { ModuleDefinition } from '../../application/modules/types';
import { createModuleRegistry } from '../../application/modules/module-registry';
import { moduleDefinitions } from '../../app/modules';
import { ServicesProvider } from '../../app/providers';
import { createRoutes } from '../../app/router';
import type { AppServices } from '../../app/services';
import { LiveRegionProvider } from '../../ui/LiveRegion';

/** `liveRegion: true` mounts the app's polite live region (as App.tsx does) to assert screen-reader announcements. */
export function renderApp(
  services: AppServices,
  path: string,
  extraModules: ModuleDefinition[] = [],
  { liveRegion = false }: { liveRegion?: boolean } = {},
) {
  const modules =
    extraModules.length === 0
      ? services.modules
      : createModuleRegistry({
          definitions: [...moduleDefinitions, ...extraModules],
          flags: () => false,
          bus: services.events,
          loadState: async () => ({ modules: {}, profile: undefined }),
        });
  const withModules = { ...services, modules };
  const flagOn = modules.all().filter((module) => module.releaseFlag === undefined);
  const router = createMemoryRouter(createRoutes({ modules: flagOn, nav: <nav aria-label="Main">nav</nav> }), {
    initialEntries: [path],
  });
  const view = render(
    <ServicesProvider services={withModules}>
      {liveRegion ? (
        <LiveRegionProvider>
          <RouterProvider router={router} />
        </LiveRegionProvider>
      ) : (
        <RouterProvider router={router} />
      )}
    </ServicesProvider>,
  );
  return { router, ...view };
}
