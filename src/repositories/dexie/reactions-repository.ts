// Reactions repository (spec 005 §Technical Design, DATA_MODEL §3.7, §4). Writes only via ReactionService, which
// derives `localDate`. Indexes: `observedAt`, `localDate`, `*mealIds`; groups are found by `observedAt` + filter.
import { ReactionSchema, type Reaction } from '../../domain/schemas/reaction';
import type { ReactionsRepository, ReadOptions } from '../types';
import { DexieRepository, type RepositoryContext } from './base-repository';
import { newestLocalDates } from './newest-local-dates';

export const REACTION_SCHEMA_VERSION = 1;

export class DexieReactionsRepository extends DexieRepository<Reaction> implements ReactionsRepository {
  constructor(ctx: RepositoryContext) {
    super(ctx, { table: 'reactions', schema: ReactionSchema, schemaVersion: REACTION_SCHEMA_VERSION });
  }

  newestLocalDates(limit: number): Promise<string[]> {
    return newestLocalDates(this.table(), limit);
  }

  async listByLocalDate(localDate: string, opts?: ReadOptions): Promise<Reaction[]> {
    return this.visible(await this.table().where('localDate').equals(localDate).sortBy('observedAt'), opts);
  }

  async listBetween(from: string, to: string, opts?: ReadOptions): Promise<Reaction[]> {
    return this.visible(await this.table().where('observedAt').between(from, to, true, true).toArray(), opts);
  }

  async listByMeal(mealId: string, opts?: ReadOptions): Promise<Reaction[]> {
    return this.visible(await this.table().where('mealIds').equals(mealId).sortBy('observedAt'), opts);
  }

  async listGroup(entryGroupId: string, observedAt: string, opts?: ReadOptions): Promise<Reaction[]> {
    const rows = await this.table().where('observedAt').equals(observedAt).toArray();
    return this.visible(
      rows.filter((row) => row.entryGroupId === entryGroupId),
      opts,
    );
  }
}
