import type { DraftRow, HealthDb } from '../../db/database';
import type { RepositoryClock } from '../types';

/** Form drafts: one row per form id, `{key: formId, formId, data, updatedAt}`. Not change-logged, never exported. */
export class DraftRepository {
  constructor(
    private readonly db: HealthDb,
    private readonly clock: RepositoryClock,
  ) {}

  async get(formId: string): Promise<DraftRow | undefined> {
    return this.db.drafts.get(formId);
  }

  async put(formId: string, data: unknown): Promise<DraftRow> {
    const row: DraftRow = { key: formId, formId, data, updatedAt: this.clock.now().toISOString() };
    await this.db.drafts.put(row);
    return row;
  }

  async delete(formId: string): Promise<void> {
    await this.db.drafts.delete(formId);
  }

  /** Number of saved drafts (spec 007: "Unsaved drafts will be discarded." before a Replace). */
  async count(): Promise<number> {
    return this.db.drafts.count();
  }
}
