// Reconcile (ADR-0010, ARCH §7): the durability mechanism behind events. Jobs belong to modules and run sequentially
// for enabled modules only — also across triggers (one shared queue). Calls to run(trigger) are debounced per trigger
// (500 ms): a burst runs the jobs once and every caller gets the same promise.
import type { Logger } from './events/event-bus';
import type { ModuleId, ModuleRegistry } from './modules/types';

/** Triggers wired in spec 001 (AC41), plus `import.completed` (spec 003 AC29: diet-stage history repair). */
export type ReconcileTrigger = 'app.started' | 'day.rolledOver' | 'network.online' | 'import.completed';

export interface ReconcileJob {
  id: string;
  moduleId: ModuleId;
  run(trigger: ReconcileTrigger): void | Promise<void>;
}

export interface Reconciler {
  /** Registers a job; returns an unregister function. */
  register(job: ReconcileJob): () => void;
  run(trigger: ReconcileTrigger): Promise<void>;
}

export interface ReconcilerDeps {
  modules: Pick<ModuleRegistry, 'isEnabled'>;
  debounceMs?: number;
  log?: Logger;
}

export const RECONCILE_DEBOUNCE_MS = 500;

interface Pending {
  timer: ReturnType<typeof setTimeout>;
  promise: Promise<void>;
  resolve: () => void;
}

export function createReconciler({ modules, debounceMs = RECONCILE_DEBOUNCE_MS, log }: ReconcilerDeps): Reconciler {
  const jobs = new Map<string, ReconcileJob>();
  const pending = new Map<ReconcileTrigger, Pending>();
  // All runs (whatever their trigger) go through one queue, so jobs never run concurrently.
  let queue: Promise<void> = Promise.resolve();

  const execute = async (trigger: ReconcileTrigger) => {
    for (const job of [...jobs.values()]) {
      if (!modules.isEnabled(job.moduleId)) continue;
      try {
        await job.run(trigger);
      } catch {
        log?.({ event: 'reconcile_job_failed', ids: { jobId: job.id, trigger } });
      }
    }
  };

  return {
    register(job) {
      jobs.set(job.id, job);
      return () => {
        jobs.delete(job.id);
      };
    },
    run(trigger) {
      const existing = pending.get(trigger);
      if (existing) clearTimeout(existing.timer);
      let resolve: () => void = () => undefined;
      const promise = existing?.promise ?? new Promise<void>((done) => (resolve = done));
      const finish = existing?.resolve ?? resolve;
      const timer = setTimeout(() => {
        pending.delete(trigger);
        queue = queue.then(() => execute(trigger)).then(finish);
      }, debounceMs);
      pending.set(trigger, { timer, promise, resolve: finish });
      return promise;
    },
  };
}
