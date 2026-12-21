// Check-in red-flag reconcile job (spec 006 AC27, §Technical Design; ADR-0010). If the app is killed after an
// autosave and before Done / leave / hidden, `finish` never ran. On `app.started`, `day.rolledOver` and
// `import.completed` (spec 007 AC26: red flags only within their recency window) this job runs
// the evaluate-only `finish` logic for every check-in row of the recency window (today − 2 … today; the reconcile window
// was extended from "today and yesterday" to match the red-flag look-back — master plan spec-gap ruling). No event and no immediate notice: created Alerts appear as the unread compact notice
// on Today (spec 005 AC29). Idempotent (dedup keys).
import { CHECKIN_RECENT_DAYS } from '../../domain/alerts/red-flag-rules';
import type { LocalDateString } from '../../domain/schemas/common';
import type { DailyHealthRepository } from '../../repositories/types';
import type { ReconcileJob, ReconcileTrigger } from '../reconcile';
import type { DailyHealthService } from './daily-health-service';

export const CHECKIN_RECONCILE_JOB_ID = 'daily-health.checkInRedFlags';

/** `import.completed` (spec 007 AC26): an import evaluates red flags only within this recency window. */
const TRIGGERS: readonly ReconcileTrigger[] = ['app.started', 'day.rolledOver', 'import.completed'];

export interface CheckInReconcileDeps {
  dailyHealth: Pick<DailyHealthRepository, 'listBetween'>;
  service: Pick<DailyHealthService, 'evaluateOnly' | 'today'>;
}

function minusDays(date: LocalDateString, days: number): LocalDateString {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day - days)).toISOString().slice(0, 10);
}

/**
 * Evaluates every live check-in row of the window, oldest date first (review 006 SF-1: one global
 * `lastCheckInEvalAt` watermark could skip a date whose finish never ran once another date was finished). At most 3
 * rows; Alerts are deduplicated, so a re-evaluation creates nothing new. `lastCheckInEvalAt` is still written by each
 * evaluation (bookkeeping only).
 */
export async function reconcileCheckIns({ dailyHealth, service }: CheckInReconcileDeps): Promise<void> {
  const today = service.today();
  const rows = await dailyHealth.listBetween(minusDays(today, CHECKIN_RECENT_DAYS), today);
  for (const row of rows) await service.evaluateOnly(row.localDate);
}

/** The reconcile job of the `daily-health` module. */
export function createCheckInReconcileJob(deps: CheckInReconcileDeps): ReconcileJob {
  return {
    id: CHECKIN_RECONCILE_JOB_ID,
    moduleId: 'daily-health',
    run: async (trigger) => {
      if (TRIGGERS.includes(trigger)) await reconcileCheckIns(deps);
    },
  };
}
