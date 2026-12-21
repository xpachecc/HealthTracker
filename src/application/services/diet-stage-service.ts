// DietStageService (spec 003 §Technical Design, ADR-0010): every stage-history mutation loads the history inside one
// transaction, asks a pure planner (`domain/diet/history-ops.ts`) for the full row-change set, writes every planned row
// through the base repository (one change row each), and emits `dietStage.changed` only after commit. A planner
// refusal throws `DietStageError` before any write, so nothing is saved. Never writes Alerts (AC26).
import { repairHistory, type HistoryWrite } from '../../domain/diet/history-invariants';
import {
  planChange,
  planDelete,
  planEdit,
  planInitial,
  planUndo,
  type CapturedRow,
  type HistoryPlan,
  type PlanError,
  type PlanResult,
  type StageRow,
} from '../../domain/diet/history-ops';
import type { StageCode } from '../../domain/reference/diet-stages';
import type { LocalDateString } from '../../domain/schemas/common';
import type { DietStageEntry } from '../../domain/schemas/diet-stage-entry';
import type { DietStageEntriesRepository, UnitOfWork } from '../../repositories/types';
import type { DomainEvent } from '../events/domain-events';
import type { EventBus } from '../events/event-bus';
import type { Clock } from '../ports/clock';
import type { IdGenerator } from '../ports/ids';

/** A planner refused the mutation; nothing was written. `error` carries codes, ids and instants only (no notes). */
export class DietStageError extends Error {
  override readonly name = 'DietStageError';
  constructor(readonly error: PlanError) {
    super(`Diet stage change refused: ${error.code}`);
  }
}

export interface DietStageServiceDeps {
  dietStages: DietStageEntriesRepository;
  uow: UnitOfWork;
  events: EventBus<DomainEvent>;
  clock: Clock;
  ids: IdGenerator;
}

export interface StageChangeResult {
  entry: DietStageEntry;
  /** Reverts the whole change (AC11) in one transaction and emits `dietStage.changed` again. */
  undo(): Promise<void>;
}

/** `date` moves the start (date→instant rule); `notes`: omitted = unchanged, `null` or blank = removed. */
export interface StageEntryPatch {
  date?: LocalDateString;
  notes?: string | null;
}

interface Executed {
  plan: HistoryPlan;
  /** Stored rows written by `put`, by id. */
  saved: Map<string, DietStageEntry>;
}

export class DietStageService {
  constructor(private readonly deps: DietStageServiceDeps) {}

  /**
   * Loads the history (incl. tombstones) inside one transaction, plans, writes every planned row and commits; then
   * emits `dietStage.changed` for the open entry, or `dietStage.cleared` when the history is now empty. Throws `DietStageError` (no writes) when the planner refuses.
   */
  private async execute(planner: (rows: readonly StageRow[], now: Date, tz: string) => PlanResult): Promise<Executed> {
    const executed = await this.deps.uow.run(['dietStageEntries', 'changes'], async () => {
      const rows = await this.deps.dietStages.all({ includeDeleted: true });
      const result = planner(rows, this.deps.clock.now(), this.deps.clock.tz());
      if (!result.ok) throw new DietStageError(result.error);
      const saved = new Map<string, DietStageEntry>();
      for (const write of result.plan.writes) await this.apply(write, saved);
      return { plan: result.plan, saved };
    });
    const open = executed.plan.open;
    if (open !== undefined) {
      this.deps.events.emit({ type: 'dietStage.changed', entryId: open.id, stageCode: open.stageCode });
    } else {
      // Only an Undo of a first stage can leave the history empty (planners keep one open entry otherwise).
      this.deps.events.emit({ type: 'dietStage.cleared' });
    }
    return executed;
  }

  private async apply(write: HistoryWrite, saved: Map<string, DietStageEntry>): Promise<void> {
    if (write.op === 'put') saved.set(write.entry.id, await this.deps.dietStages.put(write.entry));
    else if (write.op === 'delete') await this.deps.dietStages.softDelete(write.id);
    else await this.deps.dietStages.restore(write.id);
  }

  private undoer(captured: readonly CapturedRow[]): () => Promise<void> {
    return async () => {
      await this.execute((rows, now) => planUndo({ rows, captured, now }));
    };
  }

  private static created(executed: Executed, id: string): DietStageEntry {
    const entry = executed.saved.get(id);
    // Every successful initial/change plan puts the new entry, so it is always in `saved`.
    if (entry === undefined) throw new Error('Planned stage entry was not written');
    return entry;
  }

  /** First stage (AC4): one open `start` entry; `startedAt` per the date→instant rule. */
  async setInitialStage(code: StageCode, date: LocalDateString, notes?: string): Promise<DietStageEntry> {
    const newId = this.deps.ids.uuid();
    const executed = await this.execute((rows, now, tz) => planInitial({ rows, code, date, notes, now, tz, newId }));
    return DietStageService.created(executed, newId);
  }

  /**
   * Stage change in any direction (AC9–AC13): closes the open entry at the new start and opens the new one at the same
   * instant, in one transaction. With no history it behaves as `setInitialStage`.
   */
  async changeStage(code: StageCode, date: LocalDateString, notes?: string): Promise<StageChangeResult> {
    const newId = this.deps.ids.uuid();
    const executed = await this.execute((rows, now, tz) => planChange({ rows, code, date, notes, now, tz, newId }));
    return { entry: DietStageService.created(executed, newId), undo: this.undoer(executed.plan.captured) };
  }

  /**
   * Edit an entry's start date and/or note (AC19–AC20): the predecessor's `endedAt` moves with the start in the same
   * transaction; out-of-bounds dates throw `DietStageError` (`out_of_bounds`) and write nothing.
   */
  async editEntry(id: string, patch: StageEntryPatch): Promise<void> {
    await this.execute((rows, now, tz) => planEdit({ rows, id, ...patch, now, tz }));
  }

  /**
   * Soft-deletes an entry (AC21): the predecessor takes its `endedAt` and the successor's direction is recomputed.
   * The only live entry is refused (`sole_entry`, AC22). `undo()` restores every touched row exactly.
   */
  async deleteEntry(id: string): Promise<{ undo(): Promise<void> }> {
    const executed = await this.execute((rows, now) => planDelete({ rows, id, now }));
    return { undo: this.undoer(executed.plan.captured) };
  }

  /**
   * History repair (AC29), run by the `diet.repairHistory` reconcile job on `import.completed` and `app.started`. Writes only the rows
   * that change (with change rows) in one transaction and returns their number; emits `dietStage.changed` when > 0.
   */
  async repairAfterImport(): Promise<number> {
    const { count, open } = await this.deps.uow.run(['dietStageEntries', 'changes'], async () => {
      const writes = repairHistory(await this.deps.dietStages.listLive());
      const saved = new Map<string, DietStageEntry>();
      for (const write of writes) await this.apply(write, saved);
      return { count: writes.length, open: writes.length > 0 ? await this.deps.dietStages.getOpen() : undefined };
    });
    if (open !== undefined)
      this.deps.events.emit({ type: 'dietStage.changed', entryId: open.id, stageCode: open.stageCode });
    return count;
  }
}
