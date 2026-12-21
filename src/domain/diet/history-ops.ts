// Pure stage-history planners (spec 003 §Behavior, §Technical Design; AC4, AC9, AC11, AC13, AC19–AC23). Each planner
// returns the full set of row changes, or a typed error and no writes. Every plan is checked with
// `checkHistoryInvariants` on the resulting rows before it is returned, so an invalid mutation never reaches storage.
import type { StageCode } from '../reference/diet-stages';
import type { InstantString, LocalDateString } from '../schemas/common';
import { deriveDirection } from './direction';
import {
  applyHistoryWrites,
  checkHistoryInvariants,
  toPlanned,
  type HistoryViolation,
  type HistoryWrite,
  type PlannedEntry,
} from './history-invariants';
import { editStartInstantFor, startInstantFor } from './start-instant';

/** A stored row as the planners see it (full `DietStageEntry` rows qualify); tombstones carry `deletedAt`. */
export type StageRow = PlannedEntry & { deletedAt?: string };

export type PlanError =
  /** `planInitial` with live entries already present (AC4 "Given no live stage entries"). */
  | { code: 'already_set' }
  /** The picked date is after today (AC14). */
  | { code: 'future' }
  /** Change target equals the open stage (AC8: the current stage is not selectable). */
  | { code: 'same_stage'; openEntryId: string }
  /** Change start ≤ the open entry's start (AC13); carries what the "Edit history" message and link need. */
  | { code: 'before_current'; openEntryId: string; openStartedAt: InstantString }
  | { code: 'not_found'; entryId: string }
  /** Edit start outside (P.startedAt, E.endedAt) — or after now for the open entry (AC20). */
  | {
      code: 'out_of_bounds';
      entryId: string;
      predecessor?: { id: string; stageCode: StageCode; startedAt: InstantString };
      endedAt?: InstantString;
      isOpen: boolean;
    }
  /** The only live entry can't be deleted (AC22). */
  | { code: 'sole_entry'; entryId: string }
  /** The resulting history would break AC23 (e.g. an Undo after other changes). */
  | { code: 'invariant'; violations: HistoryViolation[] };

/** Previous version of a row a plan touches (`undefined` = the plan creates it); input to `planUndo`. */
export interface CapturedRow {
  id: string;
  before: StageRow | undefined;
}

export interface HistoryPlan {
  /** Apply in order, in one transaction. */
  writes: HistoryWrite[];
  captured: CapturedRow[];
  /** The open entry after the plan (for `dietStage.changed`), `undefined` if the history is empty. */
  open: PlannedEntry | undefined;
}

export type PlanResult = { ok: true; plan: HistoryPlan } | { ok: false; error: PlanError };

const ms = (instant: string): number => Date.parse(instant);

function liveSorted(rows: readonly StageRow[]): StageRow[] {
  return rows.filter((r) => r.deletedAt === undefined).sort((a, b) => ms(a.startedAt) - ms(b.startedAt));
}

/** Trimmed note, or `undefined` when blank. */
function cleanNote(notes: string | undefined): string | undefined {
  const trimmed = notes?.trim();
  return trimmed === undefined || trimmed === '' ? undefined : trimmed;
}

function withEnd(entry: PlannedEntry, endedAt: InstantString | undefined): PlannedEntry {
  const next = toPlanned(entry);
  if (endedAt === undefined) delete next.endedAt;
  else next.endedAt = endedAt;
  return next;
}

function sameFields(a: PlannedEntry, b: PlannedEntry): boolean {
  return (
    a.stageCode === b.stageCode &&
    a.startedAt === b.startedAt &&
    a.endedAt === b.endedAt &&
    a.direction === b.direction &&
    a.notes === b.notes &&
    a.tz === b.tz
  );
}

/** Captures previous versions, validates the resulting history, and builds the plan. */
function finalize(rows: readonly StageRow[], writes: HistoryWrite[], now: Date): PlanResult {
  const result = applyHistoryWrites(rows, writes);
  const violations = checkHistoryInvariants(result, now);
  if (violations.length > 0) return { ok: false, error: { code: 'invariant', violations } };
  const ids = [...new Set(writes.map((w) => (w.op === 'put' ? w.entry.id : w.id)))];
  const captured = ids.map((id) => {
    const row = rows.find((r) => r.id === id);
    return { id, before: row === undefined ? undefined : { ...row } };
  });
  return { ok: true, plan: { writes, captured, open: result.find((e) => e.endedAt === undefined) } };
}

export interface PlanInitialInput {
  rows: readonly StageRow[];
  code: StageCode;
  date: LocalDateString;
  notes?: string;
  now: Date;
  tz: string;
  newId: string;
}

/** First entry (AC4): `{stageCode, startedAt, direction:'start'}` without `endedAt`. */
export function planInitial(input: PlanInitialInput): PlanResult {
  if (liveSorted(input.rows).length > 0) return { ok: false, error: { code: 'already_set' } };
  const start = startInstantFor(input.date, input.now, input.tz);
  if (!start.ok) return { ok: false, error: { code: 'future' } };
  const entry: PlannedEntry = {
    id: input.newId,
    stageCode: input.code,
    startedAt: start.instant,
    direction: 'start',
    tz: input.tz,
  };
  const notes = cleanNote(input.notes);
  if (notes !== undefined) entry.notes = notes;
  return finalize(input.rows, [{ op: 'put', entry }], input.now);
}

export type PlanChangeInput = PlanInitialInput;

/**
 * Stage change (AC9–AC13): closes the open entry at the new start and opens a new entry at the same instant. Rules:
 * target ≠ open stage; new start > open start; new start ≤ now. No history ⇒ behaves as `planInitial`.
 */
export function planChange(input: PlanChangeInput): PlanResult {
  const live = liveSorted(input.rows);
  const open = live.find((e) => e.endedAt === undefined);
  if (live.length === 0 || open === undefined) return planInitial(input);
  if (input.code === open.stageCode) return { ok: false, error: { code: 'same_stage', openEntryId: open.id } };
  const start = startInstantFor(input.date, input.now, input.tz);
  if (!start.ok) return { ok: false, error: { code: 'future' } };
  if (ms(start.instant) <= ms(open.startedAt)) {
    return { ok: false, error: { code: 'before_current', openEntryId: open.id, openStartedAt: open.startedAt } };
  }
  const entry: PlannedEntry = {
    id: input.newId,
    stageCode: input.code,
    startedAt: start.instant,
    direction: deriveDirection(open.stageCode, input.code),
    tz: input.tz,
  };
  const notes = cleanNote(input.notes);
  if (notes !== undefined) entry.notes = notes;
  return finalize(
    input.rows,
    [
      { op: 'put', entry: withEnd(open, start.instant) },
      { op: 'put', entry },
    ],
    input.now,
  );
}

export interface PlanEditInput {
  rows: readonly StageRow[];
  id: string;
  /** New start date; omitted = unchanged. */
  date?: LocalDateString;
  /** New note; omitted = unchanged, `null` or blank = removed. */
  notes?: string | null;
  now: Date;
  tz: string;
}

/**
 * Edit an entry's start date and/or note (AC19–AC20): moves E.startedAt (instant rule incl. the keep-time exception),
 * sets the predecessor's `endedAt` to it, and recomputes the directions of E and its successor.
 */
export function planEdit(input: PlanEditInput): PlanResult {
  const live = liveSorted(input.rows);
  const index = live.findIndex((e) => e.id === input.id);
  const entry = live[index];
  if (entry === undefined) return { ok: false, error: { code: 'not_found', entryId: input.id } };
  const prev = live[index - 1];
  const next = live[index + 1];

  let startedAt = entry.startedAt;
  if (input.date !== undefined) {
    const start = editStartInstantFor(input.date, entry.startedAt, input.now, input.tz);
    const at = start.ok ? ms(start.instant) : Number.POSITIVE_INFINITY;
    const isOpen = entry.endedAt === undefined;
    const tooEarly = prev !== undefined && at <= ms(prev.startedAt);
    const tooLate = entry.endedAt === undefined ? at > input.now.getTime() : at >= ms(entry.endedAt);
    if (!start.ok || tooEarly || tooLate) {
      return {
        ok: false,
        error: {
          code: 'out_of_bounds',
          entryId: entry.id,
          isOpen,
          ...(prev !== undefined
            ? { predecessor: { id: prev.id, stageCode: prev.stageCode, startedAt: prev.startedAt } }
            : {}),
          ...(entry.endedAt !== undefined ? { endedAt: entry.endedAt } : {}),
        },
      };
    }
    startedAt = start.instant;
  }

  const updated = toPlanned(entry);
  if (startedAt !== entry.startedAt) {
    updated.startedAt = startedAt;
    updated.tz = input.tz; // DATA_MODEL §1.2: `tz` = zone at edit of the primary instant.
  }
  if (input.notes !== undefined) {
    const notes = cleanNote(input.notes ?? undefined);
    if (notes === undefined) delete updated.notes;
    else updated.notes = notes;
  }
  updated.direction = deriveDirection(prev?.stageCode, entry.stageCode);

  const writes: HistoryWrite[] = [];
  if (prev !== undefined && prev.endedAt !== startedAt) writes.push({ op: 'put', entry: withEnd(prev, startedAt) });
  if (!sameFields(updated, toPlanned(entry))) writes.push({ op: 'put', entry: updated });
  if (next !== undefined) {
    const direction = deriveDirection(entry.stageCode, next.stageCode);
    if (direction !== next.direction) writes.push({ op: 'put', entry: { ...toPlanned(next), direction } });
  }
  return finalize(input.rows, writes, input.now);
}

export interface PlanDeleteInput {
  rows: readonly StageRow[];
  id: string;
  now: Date;
}

/**
 * Delete an entry (AC21–AC22): soft-deletes E; the predecessor takes E's `endedAt` (absent if E was open, so it becomes
 * current); the successor's direction is recomputed (`start` when E was first). The only live entry is refused.
 */
export function planDelete(input: PlanDeleteInput): PlanResult {
  const live = liveSorted(input.rows);
  const index = live.findIndex((e) => e.id === input.id);
  const entry = live[index];
  if (entry === undefined) return { ok: false, error: { code: 'not_found', entryId: input.id } };
  if (live.length === 1) return { ok: false, error: { code: 'sole_entry', entryId: entry.id } };
  const prev = live[index - 1];
  const next = live[index + 1];

  const writes: HistoryWrite[] = [{ op: 'delete', id: entry.id }];
  if (prev !== undefined) writes.push({ op: 'put', entry: withEnd(prev, entry.endedAt) });
  if (next !== undefined) {
    const direction = deriveDirection(prev?.stageCode, next.stageCode);
    if (direction !== next.direction) writes.push({ op: 'put', entry: { ...toPlanned(next), direction } });
  }
  return finalize(input.rows, writes, input.now);
}

export interface PlanUndoInput {
  rows: readonly StageRow[];
  /** `captured` from the plan being undone. */
  captured: readonly CapturedRow[];
  now: Date;
}

/**
 * Undo (AC11, AC21): puts every touched row back to its captured previous version as new writes — rows the plan
 * created are soft-deleted, deleted rows are restored. Refused (`invariant`) if later changes make that invalid.
 */
export function planUndo(input: PlanUndoInput): PlanResult {
  const writes: HistoryWrite[] = [];
  for (const { id, before } of input.captured) {
    const current = input.rows.find((r) => r.id === id);
    if (before === undefined) {
      if (current !== undefined && current.deletedAt === undefined) writes.push({ op: 'delete', id });
      continue;
    }
    const wasLive = before.deletedAt === undefined;
    const isLive = current !== undefined && current.deletedAt === undefined;
    if (current !== undefined && wasLive && !isLive) writes.push({ op: 'restore', id });
    if (current !== undefined && !wasLive && isLive) writes.push({ op: 'delete', id });
    if (current === undefined || !sameFields(toPlanned(current), toPlanned(before))) {
      writes.push({ op: 'put', entry: toPlanned(before) });
    }
  }
  return finalize(input.rows, writes, input.now);
}
