// Stage-history invariants (spec 003 AC23) and the post-import repair (AC29). Pure: callers pass the rows and `now`.
import type { DietStageEntry } from '../schemas/diet-stage-entry';
import { deriveDirection } from './direction';

/** Stage fields of an entry as planned; metadata (`createdAt`, `updatedAt`, `schemaVersion`) is stamped on write. */
export type PlannedEntry = Pick<DietStageEntry, 'id' | 'stageCode' | 'startedAt' | 'direction'> & {
  endedAt?: string;
  notes?: string;
  tz?: string;
};

/**
 * One planned row change. `put` writes the whole entry (an absent `endedAt` removes it); `delete` soft-deletes;
 * `restore` clears `deletedAt` of a tombstone, after which a `put` for the same id may follow.
 */
export type HistoryWrite =
  { op: 'put'; entry: PlannedEntry } | { op: 'delete'; id: string } | { op: 'restore'; id: string };

/** The fields the invariants read. */
export type HistoryRow = Pick<DietStageEntry, 'id' | 'startedAt' | 'endedAt'> & { deletedAt?: string };

export type HistoryViolationCode =
  /** (a) ≥ 1 live entry but not exactly one without `endedAt`. */
  | 'open_count'
  /** (b) sorted by `startedAt`, a non-last entry's `endedAt` ≠ the next entry's `startedAt`. */
  | 'not_contiguous'
  /** (c) `endedAt ≤ startedAt`. */
  | 'ended_not_after_start'
  /** (d) two live entries share `startedAt`. */
  | 'duplicate_start'
  /** (e) `startedAt` after now. */
  | 'future_start';

export interface HistoryViolation {
  code: HistoryViolationCode;
  entryIds: string[];
}

const ms = (instant: string): number => Date.parse(instant);

function byStart<T extends HistoryRow>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => ms(a.startedAt) - ms(b.startedAt));
}

/** Every violation of AC23 (a)–(e) in the live rows (tombstones are ignored); empty = valid history. */
export function checkHistoryInvariants(entries: readonly HistoryRow[], now: Date): HistoryViolation[] {
  const live = byStart(entries.filter((e) => e.deletedAt === undefined));
  const violations: HistoryViolation[] = [];
  if (live.length === 0) return violations;

  const open = live.filter((e) => e.endedAt === undefined);
  if (open.length !== 1) violations.push({ code: 'open_count', entryIds: open.map((e) => e.id) });

  live.forEach((entry, index) => {
    const next = live[index + 1];
    if (next !== undefined && (entry.endedAt === undefined || ms(entry.endedAt) !== ms(next.startedAt))) {
      violations.push({ code: 'not_contiguous', entryIds: [entry.id, next.id] });
    }
    if (entry.endedAt !== undefined && ms(entry.endedAt) <= ms(entry.startedAt)) {
      violations.push({ code: 'ended_not_after_start', entryIds: [entry.id] });
    }
    if (next !== undefined && ms(next.startedAt) === ms(entry.startedAt)) {
      violations.push({ code: 'duplicate_start', entryIds: [entry.id, next.id] });
    }
    if (ms(entry.startedAt) > now.getTime()) {
      violations.push({ code: 'future_start', entryIds: [entry.id] });
    }
  });
  return violations;
}

/** Applies planned writes to `entries` and returns the resulting live entries (for validating a plan before writing). */
export function applyHistoryWrites(
  entries: readonly (PlannedEntry & { deletedAt?: string })[],
  writes: readonly HistoryWrite[],
): PlannedEntry[] {
  const rows = new Map<string, PlannedEntry>(
    entries.map(({ deletedAt: _deletedAt, ...entry }) => {
      void _deletedAt; // liveness is tracked in `gone`
      return [entry.id, entry];
    }),
  );
  const gone = new Set(entries.filter((e) => e.deletedAt !== undefined).map((e) => e.id));
  for (const write of writes) {
    if (write.op === 'put') rows.set(write.entry.id, write.entry);
    else if (write.op === 'delete') gone.add(write.id);
    else gone.delete(write.id);
  }
  return [...rows.values()].filter((e) => !gone.has(e.id));
}

/** Strips metadata, keeping the stage fields a `put` rewrites (never changes `stageCode` or `notes`). */
export function toPlanned(entry: PlannedEntry): PlannedEntry {
  const planned: PlannedEntry = {
    id: entry.id,
    stageCode: entry.stageCode,
    startedAt: entry.startedAt,
    direction: entry.direction,
  };
  if (entry.tz !== undefined) planned.tz = entry.tz;
  if (entry.endedAt !== undefined) planned.endedAt = entry.endedAt;
  if (entry.notes !== undefined) planned.notes = entry.notes;
  return planned;
}

/**
 * Post-import repair (AC29): sort live entries by `startedAt` (tie → newer `updatedAt` last), soft-delete each entry
 * sharing `startedAt` with a later-sorted one, chain every remaining non-last `endedAt` to the next `startedAt`, clear
 * the last `endedAt`, and recompute directions. Returns only the writes needed (deletes first, then changed rows);
 * `stageCode` and `notes` are never touched. Tombstones in the input are ignored.
 */
export function repairHistory(entries: readonly DietStageEntry[]): HistoryWrite[] {
  const live = entries
    .filter((e) => e.deletedAt === undefined)
    .sort((a, b) => ms(a.startedAt) - ms(b.startedAt) || ms(a.updatedAt) - ms(b.updatedAt));

  const deletes: HistoryWrite[] = [];
  const kept: DietStageEntry[] = [];
  live.forEach((entry, index) => {
    const next = live[index + 1];
    if (next !== undefined && ms(next.startedAt) === ms(entry.startedAt)) deletes.push({ op: 'delete', id: entry.id });
    else kept.push(entry);
  });

  const puts: HistoryWrite[] = [];
  kept.forEach((entry, index) => {
    const next = kept[index + 1];
    const prev = kept[index - 1];
    const endedAt = next?.startedAt;
    const direction = deriveDirection(prev?.stageCode, entry.stageCode);
    const sameEnd =
      endedAt === undefined
        ? entry.endedAt === undefined
        : entry.endedAt !== undefined && ms(entry.endedAt) === ms(endedAt);
    if (sameEnd && direction === entry.direction) return;
    const planned = toPlanned(entry);
    planned.direction = direction;
    if (endedAt === undefined) delete planned.endedAt;
    else planned.endedAt = endedAt;
    puts.push({ op: 'put', entry: planned });
  });

  return [...deletes, ...puts];
}

/**
 * Timeline rebuild for a merged history (spec 007 AC32), shared with the post-import repair (AC29): applies
 * `repairHistory` to full rows and returns only the rows it changes, each with `updatedAt = now` — duplicates
 * (same `startedAt`; the later `updatedAt` is kept) soft-deleted with `deletedAt = now`, the others with `endedAt`
 * chained to the next `startedAt`, the last left open and `direction` re-derived. Its length is the "N entries
 * adjusted" count. Empty when the history needs no change.
 */
export function rebuildTimeline(entries: readonly DietStageEntry[], now: string): DietStageEntry[] {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const changed: DietStageEntry[] = [];
  for (const write of repairHistory(entries)) {
    if (write.op === 'restore') continue; // repairHistory never restores
    const id = write.op === 'put' ? write.entry.id : write.id;
    const row = byId.get(id);
    if (row === undefined) continue;
    if (write.op === 'delete') {
      changed.push({ ...row, deletedAt: now, updatedAt: now });
      continue;
    }
    const { endedAt: _endedAt, ...rest } = row;
    void _endedAt; // replaced by the planned value below
    const next: DietStageEntry = { ...rest, direction: write.entry.direction, updatedAt: now };
    if (write.entry.endedAt !== undefined) next.endedAt = write.entry.endedAt;
    changed.push(next);
  }
  return changed;
}
