// Check-in red-flag hits "as of" a date, for re-homing (spec 005 B6, applied to check-ins by spec 006). Re-homing is
// not a new prompt, so there is no recency guard: the date is evaluated as if it were today. Shared by
// DailyHealthService and ReactionService (C5).
import { evaluateCheckInRedFlags, type RedFlagHit } from '../../domain/alerts/red-flag-rules';
import type { LocalDateString } from '../../domain/schemas/common';
import type { DailyHealthRepository } from '../../repositories/types';
import type { ModuleRegistry } from '../modules/types';

const EARLIEST_DATE = '0001-01-01';

export interface CheckInHitsDeps {
  dailyHealth: Pick<DailyHealthRepository, 'listBetween'>;
  modules: Pick<ModuleRegistry, 'isEnabled'>;
}

/** Rule hits of the check-in of `date` with the bowel/ostomy modules enabled now. */
export async function checkInHitsAsOf(deps: CheckInHitsDeps, date: LocalDateString): Promise<RedFlagHit[]> {
  // At most one row per day, so the whole history up to `date` is small; a run may start anywhere before it.
  const rows = await deps.dailyHealth.listBetween(EARLIEST_DATE, date);
  const modules = { bowel: deps.modules.isEnabled('bowel'), ostomy: deps.modules.isEnabled('ostomy') };
  return evaluateCheckInRedFlags({ rows, date, today: date, modules });
}
