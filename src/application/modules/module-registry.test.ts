import { describe, expect, it, vi } from 'vitest';
import type { PatientProfile } from '../../domain/schemas/patient-profile';
import type { DomainEvent } from '../events/domain-events';
import { createEventBus } from '../events/event-bus';
import { createFlagReader, type ReleaseFlag } from './feature-flags';
import { createModuleRegistry, type RegistryState } from './module-registry';
import type { ModuleDefinition } from './types';

const profile: PatientProfile = {
  id: 'patient-profile',
  createdAt: '2026-10-24T13:05:00.000Z',
  updatedAt: '2026-10-24T13:05:00.000Z',
  tz: 'UTC',
  schemaVersion: 1,
  allergies: [],
  intolerances: [],
  preferences: [],
  careTeam: [],
};

function setup(definitions: ModuleDefinition[], opts: { flags?: ReleaseFlag[]; state?: Partial<RegistryState> } = {}) {
  const bus = createEventBus<DomainEvent>();
  let state: RegistryState = { modules: {}, profile: undefined, ...opts.state };
  const registry = createModuleRegistry({
    definitions,
    flags: (flag) => (opts.flags ?? []).includes(flag),
    bus,
    loadState: async () => state,
  });
  const setState = (next: Partial<RegistryState>) => {
    state = { ...state, ...next };
  };
  return { bus, registry, setState };
}

const tile = { id: 'log-exercise', order: 5, labelKey: 'add.exercise', icon: 'walk', open: () => undefined };

describe('feature flags', () => {
  it("reads VITE_FLAG_* with '1' = on", () => {
    const read = createFlagReader({ VITE_FLAG_EXERCISE: '1', VITE_FLAG_GOALS: '0' });
    expect(read('VITE_FLAG_EXERCISE')).toBe(true);
    expect(read('VITE_FLAG_GOALS')).toBe(false);
    expect(read('VITE_FLAG_REPORTS')).toBe(false);
  });

  it('defaults to off in the test environment (.env.test)', () => {
    expect(createFlagReader()('VITE_FLAG_EXERCISE')).toBe(false);
  });
});

describe('module registry (AC38)', () => {
  const exercise: ModuleDefinition = {
    id: 'exercise',
    required: false,
    releaseFlag: 'VITE_FLAG_EXERCISE',
    defaultEnabled: () => true,
    addSheetTiles: [tile],
    routes: [{ path: '/log/exercise/new', load: async () => ({ default: null }) }],
  };

  it('a module whose release flag is unset is disabled regardless of settings and contributes nothing', async () => {
    const handler = vi.fn();
    const { registry, bus } = setup([{ ...exercise, eventHandlers: [{ type: 'meal.saved', handle: handler }] }], {
      state: { modules: { exercise: true } },
    });
    await registry.refresh();

    expect(registry.isEnabled('exercise')).toBe(false);
    expect(registry.enabled()).toEqual([]);
    expect(registry.enabled().flatMap((m) => m.addSheetTiles ?? [])).toEqual([]);
    bus.emit({ type: 'meal.saved', id: 'x', localDate: '2026-10-24' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('the same module is enabled with its contributions when the flag is on', async () => {
    const handler = vi.fn();
    const { registry, bus } = setup([{ ...exercise, eventHandlers: [{ type: 'meal.saved', handle: handler }] }], {
      flags: ['VITE_FLAG_EXERCISE'],
    });
    await registry.refresh();

    expect(registry.isEnabled('exercise')).toBe(true);
    expect(registry.enabled().flatMap((m) => m.addSheetTiles ?? [])).toEqual([tile]);
    bus.emit({ type: 'meal.saved', id: 'x', localDate: '2026-10-24' });
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('module registry (AC39)', () => {
  const ostomy: ModuleDefinition = { id: 'ostomy', required: false, defaultEnabled: (p) => p !== undefined };

  it('uses settings.modules[id] when set (true or false)', async () => {
    const on = setup([ostomy], { state: { modules: { ostomy: true } } });
    await on.registry.refresh();
    expect(on.registry.isEnabled('ostomy')).toBe(true);

    const off = setup([ostomy], { state: { modules: { ostomy: false }, profile } });
    await off.registry.refresh();
    expect(off.registry.isEnabled('ostomy')).toBe(false);
  });

  it('falls back to defaultEnabled(profile) when no override exists', async () => {
    const without = setup([ostomy]);
    await without.registry.refresh();
    expect(without.registry.isEnabled('ostomy')).toBe(false);

    const withProfile = setup([ostomy], { state: { profile } });
    await withProfile.registry.refresh();
    expect(withProfile.registry.isEnabled('ostomy')).toBe(true);
  });

  it('required modules are always enabled', async () => {
    const { registry } = setup([{ id: 'meals', required: true, defaultEnabled: () => false }], {
      state: { modules: { meals: false } },
    });
    await registry.refresh();
    expect(registry.isEnabled('meals')).toBe(true);
  });

  it('a module with an unmet dependsOn is disabled', async () => {
    const goals: ModuleDefinition = { id: 'goals', required: false, defaultEnabled: () => true, dependsOn: ['ostomy'] };
    const { registry } = setup([ostomy, goals]);
    await registry.refresh();
    expect(registry.isEnabled('goals')).toBe(false);
  });

  it('a dependency reached through two paths ("diamond") is still enabled (review 001 #1)', async () => {
    const { registry } = setup([
      { id: 'meals', required: true, defaultEnabled: () => true },
      { id: 'reactions', required: true, defaultEnabled: () => true, dependsOn: ['meals'] },
      { id: 'goals', required: false, defaultEnabled: () => true, dependsOn: ['meals', 'reactions'] },
    ]);
    await registry.refresh();
    expect(registry.isEnabled('goals')).toBe(true);
  });

  it('a dependency chain is enabled when every link is, and a real cycle is disabled', async () => {
    const chain = setup([
      { id: 'meals', required: true, defaultEnabled: () => true },
      { id: 'reactions', required: false, defaultEnabled: () => true, dependsOn: ['meals'] },
      { id: 'goals', required: false, defaultEnabled: () => true, dependsOn: ['reactions'] },
    ]);
    await chain.registry.refresh();
    expect(chain.registry.isEnabled('goals')).toBe(true);

    const cycle = setup([
      { id: 'goals', required: false, defaultEnabled: () => true, dependsOn: ['reports'] },
      { id: 'reports', required: false, defaultEnabled: () => true, dependsOn: ['goals'] },
    ]);
    await cycle.registry.refresh();
    expect(cycle.registry.isEnabled('goals')).toBe(false);
  });

  it('unknown modules are disabled', () => {
    expect(setup([]).registry.isEnabled('reports')).toBe(false);
  });

  it.each(['profile.updated', 'settings.updated'] as const)(
    'subscribers fire after %s with the new state applied',
    async (type) => {
      const { registry, bus, setState } = setup([ostomy]);
      await registry.refresh();
      const seen: boolean[] = [];
      const unsubscribe = registry.subscribe(() => seen.push(registry.isEnabled('ostomy')));

      setState({ modules: { ostomy: true } });
      bus.emit({ type });
      await vi.waitFor(() => expect(seen).toEqual([true]));

      unsubscribe();
      bus.emit({ type });
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(seen).toEqual([true]);
    },
  );
});

describe('state reload failures (review 006 SF-2)', () => {
  it('a rejecting loadState after settings.updated is caught and logged; the previous state is kept', async () => {
    const bus = createEventBus<DomainEvent>();
    const log = vi.fn();
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    let fail = false;
    const registry = createModuleRegistry({
      definitions: [{ id: 'bowel', required: false, defaultEnabled: () => false }],
      flags: () => false,
      bus,
      loadState: async () => {
        if (fail) throw new Error('DatabaseClosedError');
        return { modules: { bowel: true }, profile: undefined };
      },
      log,
    });
    await registry.refresh();
    fail = true;
    bus.emit({ type: 'settings.updated' });
    bus.emit({ type: 'profile.updated' });
    await new Promise((resolve) => setTimeout(resolve, 10));
    process.off('unhandledRejection', unhandled);
    expect(unhandled).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith({ event: 'module_refresh_failed' });
    expect(log).toHaveBeenCalledTimes(2);
    expect(registry.isEnabled('bowel')).toBe(true);
  });
});
