// Combine: alert dedup after merge (spec 007 AC33). Live alerts sharing a `dedupKey` keep the one with the earliest
// `createdAt` (tie → lower id, for determinism); the others are soft-deleted with `deletedAt = updatedAt = now`. Pure.
import type { Alert } from '../schemas/alert';

/** Returns only the alerts to soft-delete. */
export function dedupAlerts(alerts: readonly Alert[], now: string): Alert[] {
  const groups = new Map<string, Alert[]>();
  for (const alert of alerts) {
    if (alert.deletedAt !== undefined) continue;
    groups.set(alert.dedupKey, [...(groups.get(alert.dedupKey) ?? []), alert]);
  }
  const removed: Alert[] = [];
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const [, ...others] = [...group].sort(
      (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
    for (const alert of others) removed.push({ ...alert, deletedAt: now, updatedAt: now });
  }
  return removed;
}
