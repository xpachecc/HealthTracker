// Red-flag Alert writer shared by ReactionService (spec 005) and DailyHealthService (spec 006): dedup per rule and
// local day across reactions and check-ins (`dedupKey`, spec 005 AC30 / 006 AC29), then put new Alerts in rule
// order. Runs inside the caller's transaction (the UnitOfWork must include `alerts` and `changes`).
import { RedFlagRules, redFlagAlertFields } from '../../domain/alerts/red-flag-provider';
import type { RedFlagHit } from '../../domain/alerts/red-flag-rules';
import type { Alert } from '../../domain/schemas/alert';
import type { AlertsRepository } from '../../repositories/types';
import type { IdGenerator } from '../ports/ids';

/**
 * For each hit: an existing live Alert with the same `dedupKey` means no new Alert, and it joins the returned notice
 * list only while unread; otherwise a new unread Alert is created from the static provider. Returns the Alerts the
 * notice shows, in hit order.
 */
export async function writeRedFlagHits(
  deps: { alerts: AlertsRepository; ids: IdGenerator },
  hits: readonly RedFlagHit[],
): Promise<Alert[]> {
  const shown: Alert[] = [];
  for (const hit of hits) {
    const existing = await deps.alerts.findLiveByDedupKey(hit.dedupKey);
    if (existing !== undefined) {
      if (existing.status === 'unread') shown.push(existing);
      continue;
    }
    shown.push(await deps.alerts.put({ id: deps.ids.uuid(), ...redFlagAlertFields(RedFlagRules, hit) }));
  }
  return shown;
}
