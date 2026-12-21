import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createReconciler } from './reconcile';
import type { ModuleId } from './modules/types';

const enabled = (ids: ModuleId[]) => ({ isEnabled: (id: ModuleId) => ids.includes(id) });

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('reconcile (AC41)', () => {
  it('resolves without error when no jobs are registered', async () => {
    const reconciler = createReconciler({ modules: enabled([]) });
    const done = reconciler.run('app.started');
    await vi.advanceTimersByTimeAsync(500);
    await expect(done).resolves.toBeUndefined();
  });

  it('debounces 500 ms per trigger: a burst runs the jobs once', async () => {
    const run = vi.fn();
    const reconciler = createReconciler({ modules: enabled(['goals']) });
    reconciler.register({ id: 'goals.reevaluate', moduleId: 'goals', run });

    const first = reconciler.run('network.online');
    await vi.advanceTimersByTimeAsync(300);
    const second = reconciler.run('network.online');
    await vi.advanceTimersByTimeAsync(499);
    expect(run).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);

    await Promise.all([first, second]);
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith('network.online');
  });

  it('debounces each trigger independently', async () => {
    const run = vi.fn();
    const reconciler = createReconciler({ modules: enabled(['goals']) });
    reconciler.register({ id: 'job', moduleId: 'goals', run });

    const a = reconciler.run('app.started');
    const b = reconciler.run('day.rolledOver');
    await vi.advanceTimersByTimeAsync(500);
    await Promise.all([a, b]);
    expect(run.mock.calls.map(([trigger]) => trigger).sort()).toEqual(['app.started', 'day.rolledOver']);
  });

  it('runs jobs of enabled modules sequentially and skips disabled modules', async () => {
    const order: string[] = [];
    const reconciler = createReconciler({ modules: enabled(['goals', 'daily-health']) });
    reconciler.register({
      id: 'slow',
      moduleId: 'goals',
      run: async () => {
        await new Promise((resolve) => setTimeout(resolve, 100));
        order.push('slow');
      },
    });
    reconciler.register({ id: 'skipped', moduleId: 'exercise', run: () => void order.push('skipped') });
    reconciler.register({ id: 'fast', moduleId: 'daily-health', run: () => void order.push('fast') });

    const done = reconciler.run('app.started');
    await vi.advanceTimersByTimeAsync(600);
    await done;
    expect(order).toEqual(['slow', 'fast']);
  });

  it('runs for different triggers never overlap (one shared queue) (review 001 #7)', async () => {
    let running = 0;
    let maxConcurrent = 0;
    const calls: string[] = [];
    const reconciler = createReconciler({ modules: enabled(['goals']) });
    reconciler.register({
      id: 'slow',
      moduleId: 'goals',
      run: async (trigger) => {
        running += 1;
        maxConcurrent = Math.max(maxConcurrent, running);
        await new Promise((resolve) => setTimeout(resolve, 300));
        calls.push(trigger);
        running -= 1;
      },
    });

    const started = reconciler.run('app.started');
    await vi.advanceTimersByTimeAsync(100);
    const online = reconciler.run('network.online');
    await vi.advanceTimersByTimeAsync(2000);
    await Promise.all([started, online]);

    expect(maxConcurrent).toBe(1);
    expect(calls).toEqual(['app.started', 'network.online']);
  });

  it('a failing job is logged (ids only) and does not stop the others', async () => {
    const log = vi.fn();
    const after = vi.fn();
    const reconciler = createReconciler({ modules: enabled(['goals']), log });
    reconciler.register({
      id: 'broken',
      moduleId: 'goals',
      run: () => {
        throw new Error('bug');
      },
    });
    reconciler.register({ id: 'after', moduleId: 'goals', run: after });

    const done = reconciler.run('app.started');
    await vi.advanceTimersByTimeAsync(500);
    await done;
    expect(after).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith({ event: 'reconcile_job_failed', ids: { jobId: 'broken', trigger: 'app.started' } });
  });

  it('unregistered jobs no longer run', async () => {
    const run = vi.fn();
    const reconciler = createReconciler({ modules: enabled(['goals']) });
    reconciler.register({ id: 'job', moduleId: 'goals', run })();
    const done = reconciler.run('app.started');
    await vi.advanceTimersByTimeAsync(500);
    await done;
    expect(run).not.toHaveBeenCalled();
  });
});
