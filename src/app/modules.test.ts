import { describe, expect, it } from 'vitest';
import { createEventBus } from '../application/events/event-bus';
import { createModuleRegistry } from '../application/modules/module-registry';
import { moduleDefinitions } from './modules';

function setup(definitions: typeof moduleDefinitions) {
  const registry = createModuleRegistry({
    definitions,
    flags: () => false,
    bus: createEventBus(),
    loadState: async () => ({ modules: {}, profile: undefined }),
  });
  return { registry };
}

describe('v1 module definitions (app/modules.ts)', () => {
  it('registers core, diet, meals, reactions, daily-health as required; ostomy, bowel optional; flagged modules off', async () => {
    const { registry } = setup(moduleDefinitions);
    await registry.refresh();

    expect(moduleDefinitions.map((m) => m.id)).toEqual([
      'core',
      'diet',
      'meals',
      'reactions',
      'daily-health',
      'ostomy',
      'bowel',
      'exercise',
      'goals',
      'reports',
      'ai-notes',
    ]);
    expect(moduleDefinitions.filter((m) => m.required).map((m) => m.id)).toEqual([
      'core',
      'diet',
      'meals',
      'reactions',
      'daily-health',
    ]);
    expect(
      Object.fromEntries(moduleDefinitions.filter((m) => m.releaseFlag).map((m) => [m.id, m.releaseFlag])),
    ).toEqual({
      exercise: 'VITE_FLAG_EXERCISE',
      goals: 'VITE_FLAG_GOALS',
      reports: 'VITE_FLAG_REPORTS',
      'ai-notes': 'VITE_FLAG_AI_NOTES',
    });
    expect(registry.enabled().map((m) => m.id)).toEqual([
      'core',
      'diet',
      'meals',
      'reactions',
      'daily-health',
      'bowel',
    ]);
  });
});
