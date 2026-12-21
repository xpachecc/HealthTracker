// Alerts repository (spec 004 §B9, DATA_MODEL §3.12). Alerts are owned dependents of their entry (ADR-0003 rev).
import { AlertSchema, type Alert, type AlertRelatedType } from '../../domain/schemas/alert';
import type { Meal } from '../../domain/schemas/meal';
import type { AlertsRepository, ReadOptions } from '../types';
import { DexieRepository, type RepositoryContext } from './base-repository';

export const ALERT_SCHEMA_VERSION = 1;

export class DexieAlertsRepository extends DexieRepository<Alert> implements AlertsRepository {
  constructor(ctx: RepositoryContext) {
    super(ctx, { table: 'alerts', schema: AlertSchema, schemaVersion: ALERT_SCHEMA_VERSION });
  }

  async listForRelated(relatedType: AlertRelatedType, relatedId: string, opts?: ReadOptions): Promise<Alert[]> {
    return this.visible(
      await this.table().where('[relatedType+relatedId]').equals([relatedType, relatedId]).toArray(),
      opts,
    );
  }

  async listUnread(): Promise<Alert[]> {
    return this.visible(await this.table().where('status').equals('unread').sortBy('createdAt'));
  }

  async listForMeal(
    meal: Pick<Meal, 'id'> & { items: readonly Pick<Meal['items'][number], 'id'>[] },
    opts?: ReadOptions,
  ): Promise<Alert[]> {
    // Item alerts are found by the meal's own item ids (alerts of items removed by an earlier edit were already
    // soft-deleted with that edit; a meal delete/restore matches the items present at delete time).
    const keys: [string, string][] = [
      ['meal', meal.id],
      ...meal.items.map((item): [string, string] => ['meal_item', item.id]),
    ];
    return this.visible(await this.table().where('[relatedType+relatedId]').anyOf(keys).toArray(), opts);
  }

  async listUnreadRedFlags(): Promise<Alert[]> {
    const unread = await this.table().where('status').equals('unread').sortBy('createdAt');
    return this.visible(unread).filter((alert) => alert.kind === 'red_flag');
  }

  async findLiveByDedupKey(dedupKey: string): Promise<Alert | undefined> {
    // Red flags are few (≤ hundreds), so a scan of the `kind` index is enough (spec 005 §Technical Design).
    const rows = await this.table().where('kind').equals('red_flag').toArray();
    return this.visible(rows).find((alert) => alert.dedupKey === dedupKey);
  }
}
