import { createContext, useCallback, useContext, useSyncExternalStore, type ReactNode } from 'react';
import type { ModuleDefinition } from '../application/modules/types';
import type { AppServices } from './services';

const ServicesContext = createContext<AppServices | null>(null);

export function ServicesProvider({ services, children }: { services: AppServices; children: ReactNode }) {
  return <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>;
}

export function useServices(): AppServices {
  const services = useContext(ServicesContext);
  if (!services) throw new Error('useServices must be used inside <ServicesProvider>');
  return services;
}

/** Enabled module definitions; re-renders when the registry re-evaluates (profile/settings changed). */
export function useEnabledModules(): ModuleDefinition[] {
  const { modules } = useServices();
  const subscribe = useCallback((onChange: () => void) => modules.subscribe(onChange), [modules]);
  const snapshot = useSyncExternalStore(subscribe, () => enabledKey(modules.enabled()));
  return modules.enabled().filter((module) => snapshot.split(',').includes(module.id));
}

const enabledKey = (modules: ModuleDefinition[]) => modules.map((module) => module.id).join(',');
