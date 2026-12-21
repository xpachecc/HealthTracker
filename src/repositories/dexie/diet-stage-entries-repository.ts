// Diet-stage history repository (spec 003 §Technical Design, DATA_MODEL §3.3). Writes go through the base repository
// (stamps metadata, one change row per write); the only caller that writes is DietStageService.
import { DietStageEntrySchema, type DietStageEntry } from '../../domain/schemas/diet-stage-entry';
import type { DietStageEntriesRepository } from '../types';
import { DexieRepository, type RepositoryContext } from './base-repository';

export const DIET_STAGE_ENTRY_SCHEMA_VERSION = 1;

export class DexieDietStageEntriesRepository extends DexieRepository<DietStageEntry> implements DietStageEntriesRepository {
  constructor(ctx: RepositoryContext) {
    super(ctx, { table: 'dietStageEntries', schema: DietStageEntrySchema, schemaVersion: DIET_STAGE_ENTRY_SCHEMA_VERSION });
  }

  async listLive(): Promise<DietStageEntry[]> {
    // `startedAt` is indexed (DATA_MODEL §4); ISO UTC strings with ms sort chronologically.
    return this.table()
      .orderBy('startedAt')
      .filter((row) => row.deletedAt === undefined)
      .toArray();
  }

  async getOpen(): Promise<DietStageEntry | undefined> {
    const live = await this.listLive();
    return live.filter((row) => row.endedAt === undefined).at(-1);
  }
}
