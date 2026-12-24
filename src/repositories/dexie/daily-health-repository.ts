// Daily-health repository (spec 006 §Technical Design, DATA_MODEL §3.9, §4). Index `localDate` is not unique, so one
// live row per date is enforced here: `upsertByLocalDate` reads and writes the date inside one read-write transaction
// (IndexedDB serializes overlapping rw transactions on the same store, so concurrent upserts cannot both insert).
import { DailyHealthSchema, type DailyHealth } from '../../domain/schemas/daily-health';
import type { DailyHealthRepository, EntityInput, ReadOptions } from '../types';
import { DexieRepository, type RepositoryContext } from './base-repository';
import { newestLocalDates } from './newest-local-dates';

export const DAILY_HEALTH_SCHEMA_VERSION = 1;

const byUpdatedDesc = (a: DailyHealth, b: DailyHealth) =>
  a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0;

export class DexieDailyHealthRepository extends DexieRepository<DailyHealth> implements DailyHealthRepository {
  constructor(ctx: RepositoryContext) {
    super(ctx, { table: 'dailyHealth', schema: DailyHealthSchema, schemaVersion: DAILY_HEALTH_SCHEMA_VERSION });
  }

  /** Live row first, then tombstones newest first. */
  private async rowsOf(localDate: string): Promise<DailyHealth[]> {
    const rows = await this.table().where('localDate').equals(localDate).toArray();
    const live = rows.filter((row) => row.deletedAt === undefined);
    const tombstones = rows.filter((row) => row.deletedAt !== undefined).sort(byUpdatedDesc);
    return [...live, ...tombstones];
  }

  newestLocalDates(limit: number): Promise<string[]> {
    return newestLocalDates(this.table(), limit);
  }

  async getByLocalDate(localDate: string, opts?: ReadOptions): Promise<DailyHealth | undefined> {
    return this.visible(await this.rowsOf(localDate), opts)[0];
  }

  async listBetween(fromDate: string, toDate: string, opts?: ReadOptions): Promise<DailyHealth[]> {
    const rows = await this.table().where('localDate').between(fromDate, toDate, true, true).sortBy('localDate');
    return this.visible(rows, opts);
  }

  async upsertByLocalDate(input: EntityInput<DailyHealth>): Promise<DailyHealth> {
    return this.write(async () => {
      const now = this.nowIso();
      const target = (await this.rowsOf(input.localDate))[0];
      const candidate = this.stamp({ ...input, id: target?.id ?? input.id }, target, now) as Record<string, unknown>;
      // Reviving a tombstone: same id, `deletedAt` removed (spec 006 AC5).
      delete candidate.deletedAt;
      // `tz` stays the zone at creation (spec 006 B1, B9).
      if (target !== undefined) candidate.tz = target.tz;
      const entity = this.config.schema.parse(candidate);
      await this.table().put(entity);
      await this.logChange(entity.id, 'put', now);
      return entity;
    });
  }
}
