// Seeded random stage-history operations for the planner property test (spec 003 AC23, plan 003-A5). Synthetic only.
// `StageHistorySim` applies planned writes the way the base repository does: `put` replaces the stage fields and
// keeps `deletedAt`; `delete` sets `deletedAt`; `restore` clears it.
import { localDateOf } from '../../domain/dates/local-date';
import type { HistoryWrite } from '../../domain/diet/history-invariants';
import type { CapturedRow, PlanResult, StageRow } from '../../domain/diet/history-ops';
import { STAGE_CODES, type StageCode } from '../../domain/reference/diet-stages';
import { createRng } from './two-year-dataset';

export { createRng };

export type StageOp =
  | { kind: 'set'; code: StageCode; daysAgo: number; notes?: string }
  | { kind: 'change'; code: StageCode; daysAgo: number; notes?: string }
  | { kind: 'edit'; pick: number; daysAgo?: number; notes?: string | null }
  | { kind: 'delete'; pick: number }
  | { kind: 'undo'; pick: number }
  /** Moves the clock forward. */
  | { kind: 'tick'; minutes: number };

const pickOf = <T>(rng: () => number, items: readonly T[]): T => items[Math.floor(rng() * items.length)] as T;
const int = (rng: () => number, max: number): number => Math.floor(rng() * (max + 1));

/** One random operation. `daysAgo` of -1 means tomorrow (must be rejected). */
export function randomStageOp(rng: () => number): StageOp {
  const roll = rng();
  const daysAgo = rng() < 0.05 ? -1 : rng() < 0.4 ? 0 : int(rng, 20);
  const notes = rng() < 0.3 ? pickOf(rng, ['  advised at clinic  ', 'Dr. A at follow-up', '   ']) : undefined;
  if (roll < 0.1) return { kind: 'set', code: pickOf(rng, STAGE_CODES), daysAgo, notes };
  if (roll < 0.4) return { kind: 'change', code: pickOf(rng, STAGE_CODES), daysAgo, notes };
  if (roll < 0.6) {
    return {
      kind: 'edit',
      pick: rng(),
      ...(rng() < 0.8 ? { daysAgo } : {}),
      ...(rng() < 0.3 ? { notes: rng() < 0.5 ? null : 'edited' } : {}),
    };
  }
  if (roll < 0.72) return { kind: 'delete', pick: rng() };
  if (roll < 0.85) return { kind: 'undo', pick: rng() };
  return { kind: 'tick', minutes: pickOf(rng, [1, 30, 60 * 5, 60 * 24, 60 * 24 * 3]) };
}

/** In-memory stand-in for the `dietStageEntries` table. */
export class StageHistorySim {
  private readonly table = new Map<string, StageRow>();
  private nextId = 0;
  /** Captures of successful plans, newest last (for random Undo, including stale ones). */
  readonly undoStack: CapturedRow[][] = [];

  constructor(
    public now: Date,
    public readonly tz: string,
  ) {}

  rows(): StageRow[] {
    return [...this.table.values()].map((r) => ({ ...r }));
  }

  live(): StageRow[] {
    return this.rows()
      .filter((r) => r.deletedAt === undefined)
      .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
  }

  newId(): string {
    this.nextId += 1;
    return `00000000-0000-4000-8000-${String(this.nextId).padStart(12, '0')}`;
  }

  /** Local date `daysAgo` days before now (negative = in the future). */
  dateDaysAgo(daysAgo: number): string {
    return localDateOf(new Date(this.now.getTime() - daysAgo * 86_400_000), this.tz);
  }

  tick(minutes: number): void {
    this.now = new Date(this.now.getTime() + minutes * 60_000);
  }

  /** Applies a successful plan's writes and remembers its capture. Returns the number of writes. */
  apply(result: PlanResult): number {
    if (!result.ok) return 0;
    this.applyWrites(result.plan.writes);
    this.undoStack.push(result.plan.captured);
    return result.plan.writes.length;
  }

  applyWrites(writes: readonly HistoryWrite[]): void {
    for (const write of writes) {
      if (write.op === 'put') {
        const existing = this.table.get(write.entry.id);
        const row: StageRow = { ...write.entry };
        if (existing?.deletedAt !== undefined) row.deletedAt = existing.deletedAt;
        this.table.set(row.id, row);
      } else {
        const existing = this.table.get(write.id);
        if (existing === undefined) throw new Error(`${write.op} of unknown row ${write.id}`);
        const row = { ...existing };
        if (write.op === 'delete') row.deletedAt = this.now.toISOString();
        else delete row.deletedAt;
        this.table.set(row.id, row);
      }
    }
  }
}
