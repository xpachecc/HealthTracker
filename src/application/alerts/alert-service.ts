// AlertService (spec 004 D8, UX §6.9): read status of alerts. Opening an alert marks it read; "Mark all as read".
// Alerts are never deleted individually in v1 (they follow their related entry, ADR-0003 rev). Shared with spec 005.
import type { Meal } from '../../domain/schemas/meal';
import type { AlertsRepository, UnitOfWork } from '../../repositories/types';
import type { Clock } from '../ports/clock';

export interface AlertServiceDeps {
  alerts: AlertsRepository;
  uow: UnitOfWork;
  clock: Clock;
}

export class AlertService {
  constructor(private readonly deps: AlertServiceDeps) {}

  /**
   * `unread` → `read` with `readAt` = now, one change row per alert, all in one transaction. Takes one id or the ids of
   * every alert in a red-flag notice (spec 005 AC29, AC32: Dismiss/Details mark all of them read). Already read,
   * dismissed or unknown ids are skipped. Returns true when at least one alert changed.
   */
  async markRead(ids: string | readonly string[]): Promise<boolean> {
    const { alerts, uow, clock } = this.deps;
    const list = typeof ids === 'string' ? [ids] : ids;
    return uow.run(['alerts', 'changes'], async () => {
      const readAt = clock.now().toISOString();
      let changed = false;
      for (const id of new Set(list)) {
        const alert = await alerts.get(id);
        if (alert === undefined || alert.status !== 'unread') continue;
        await alerts.put({ ...alert, status: 'read', readAt });
        changed = true;
      }
      return changed;
    });
  }

  /**
   * Opening a meal's detail marks its live unread notes read (UX F4; plan 004-E7, user decision 2026-10-26), in one
   * transaction; returns how many changed.
   */
  async markMealNotesRead(meal: Pick<Meal, 'id'> & { items: readonly { id: string }[] }): Promise<number> {
    const { alerts, uow, clock } = this.deps;
    return uow.run(['alerts', 'changes'], async () => {
      const readAt = clock.now().toISOString();
      const unread = (await alerts.listForMeal(meal)).filter((alert) => alert.status === 'unread');
      for (const alert of unread) await alerts.put({ ...alert, status: 'read', readAt });
      return unread.length;
    });
  }

  /** Every live unread alert → `read` in one transaction; returns how many changed. */
  async markAllRead(): Promise<number> {
    const { alerts, uow, clock } = this.deps;
    return uow.run(['alerts', 'changes'], async () => {
      const readAt = clock.now().toISOString();
      const unread = await alerts.listUnread();
      for (const alert of unread) await alerts.put({ ...alert, status: 'read', readAt });
      return unread.length;
    });
  }
}
