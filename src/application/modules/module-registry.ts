// Module registry (ARCH §5): isEnabled = flagOn && (required || settings.modules[id] ?? defaultEnabled(profile)),
// and a module whose dependsOn modules are not all enabled is disabled. Modules whose release flag is off contribute
// nothing: their event handlers are never registered and enabled() never returns them.
import type { PatientProfile } from '../../domain/schemas/patient-profile';
import type { DomainEvent } from '../events/domain-events';
import type { EventBus, Logger } from '../events/event-bus';
import type { FlagReader } from './feature-flags';
import type { ModuleDefinition, ModuleId, ModuleRegistry } from './types';

export interface RegistryState {
  modules: Partial<Record<ModuleId, boolean>>;
  profile: PatientProfile | undefined;
}

export interface ModuleRegistryDeps {
  definitions: ModuleDefinition[];
  flags: FlagReader;
  bus: EventBus<DomainEvent>;
  /** Loads the current settings overrides and profile (re-run on `profile.updated` / `settings.updated`). */
  loadState: () => Promise<RegistryState>;
  /** Dev logger (event names only, never data) for a failed reload, e.g. a closed database. */
  log?: Logger;
}

export interface LoadableModuleRegistry extends ModuleRegistry {
  /** Reloads state and notifies subscribers. */
  refresh(): Promise<void>;
}

export function createModuleRegistry(deps: ModuleRegistryDeps): LoadableModuleRegistry {
  const definitions = [...deps.definitions];
  const byId = new Map(definitions.map((definition) => [definition.id, definition]));
  const listeners = new Set<() => void>();
  let state: RegistryState = { modules: {}, profile: undefined };

  const flagOn = (definition: ModuleDefinition) =>
    definition.releaseFlag === undefined || deps.flags(definition.releaseFlag);

  // `path` holds the modules on the current recursion path only, so a shared dependency reached twice ("diamond") is
  // fine and only a genuine cycle counts as disabled.
  const isEnabled = (id: ModuleId, path: Set<ModuleId> = new Set()): boolean => {
    const definition = byId.get(id);
    if (!definition || !flagOn(definition) || path.has(id)) return false;
    path.add(id);
    const dependenciesMet = (definition.dependsOn ?? []).every((dependency) => isEnabled(dependency, path));
    path.delete(id);
    if (!dependenciesMet) return false;
    if (definition.required) return true;
    return state.modules[id] ?? definition.defaultEnabled(state.profile);
  };

  const refresh = async () => {
    state = await deps.loadState();
    for (const listener of [...listeners]) listener();
  };

  // Wire handlers of flag-on modules only; each handler runs only while its module is enabled at runtime.
  for (const definition of definitions.filter(flagOn)) {
    for (const registration of definition.eventHandlers ?? []) {
      deps.bus.on(registration.type, (event: DomainEvent) => {
        if (isEnabled(definition.id)) return (registration.handle as (e: DomainEvent) => void | Promise<void>)(event);
      });
    }
  }
  // Review 006 SF-2: a reload that fails (e.g. DatabaseClosedError after the database was closed) keeps the previous
  // state and is logged instead of surfacing as an unhandled rejection.
  const onStateChange = () => {
    refresh().catch(() => deps.log?.({ event: 'module_refresh_failed' }));
  };
  deps.bus.on('profile.updated', onStateChange);
  deps.bus.on('settings.updated', onStateChange);

  return {
    all: () => [...definitions],
    isEnabled: (id) => isEnabled(id),
    enabled: () => definitions.filter((definition) => isEnabled(definition.id)),
    subscribe(callback) {
      listeners.add(callback);
      return () => listeners.delete(callback);
    },
    refresh,
  };
}
