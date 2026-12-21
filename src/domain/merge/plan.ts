// Import step 6 (spec 007 B3/B4): plans what a restore writes, from a validated, normalized envelope. Replace writes
// every file row; Combine matches rows by `id` (absent → insert, present → LWW on the whole row, tombstones
// participate), singletons by their fixed ids, and `DailyHealth` live rows by their natural key `localDate` (winner's
// fields under the local id). Pure: the plan is applied by ImportService in one transaction.
import { USER_TABLE_NAMES, type ExportEnvelopeV1, type UserTableName } from '../schemas/export-envelope';
import type { Alert } from '../schemas/alert';
import type { DailyHealth } from '../schemas/daily-health';
import { checkHistoryInvariants, rebuildTimeline } from '../diet/history-invariants';
import { dedupAlerts } from './alert-dedup';
import { incomingWins } from './lww';
import { remapHiddenSymptoms, remapReactionSymptom, matchCustomSymptoms } from './remap-custom-symptoms';
import { matchFoods, mergeMatchedFood, remapGoalFood, remapMealFoods } from './remap-foods';
import type { ImportMode, LocalTables } from './validate';

export type Tables = ExportEnvelopeV1['tables'];
type Row = { id: string; updatedAt: string; deletedAt?: string };

export interface TableCounts {
  /** Rows whose id is new on this device. */
  inserted: number;
  /** Existing local rows the import rewrites. */
  updated: number;
}

export interface ImportPlan {
  mode: ImportMode;
  /** Rows to write per table: every file row (replace), or inserts plus changed rows (merge). */
  writes: Tables;
  counts: Record<UserTableName, TableCounts>;
  /** Stage-history entries changed by the timeline rebuild (merge only). */
  stageAdjustments: number;
  /** Merge would change nothing ("Nothing new to add."). Always false for replace. */
  isNoop: boolean;
}

function emptyTables(): Tables {
  return Object.fromEntries(USER_TABLE_NAMES.map((name) => [name, []])) as unknown as Tables;
}

/** Replace: the file becomes the device's data. */
export function planReplace(envelope: ExportEnvelopeV1): ImportPlan {
  const counts = Object.fromEntries(
    USER_TABLE_NAMES.map((name) => [name, { inserted: envelope.tables[name].length, updated: 0 }]),
  ) as Record<UserTableName, TableCounts>;
  return { mode: 'replace', writes: envelope.tables, counts, stageAdjustments: 0, isNoop: false };
}

interface TableMerge<T extends Row> {
  writes: T[];
  counts: TableCounts;
}

function mergeById<T extends Row>(incoming: readonly T[], local: readonly T[]): TableMerge<T> {
  const localById = new Map(local.map((row) => [row.id, row]));
  const writes: T[] = [];
  const counts: TableCounts = { inserted: 0, updated: 0 };
  for (const row of incoming) {
    const existing = localById.get(row.id);
    if (existing === undefined) {
      writes.push(row);
      counts.inserted += 1;
    } else if (incomingWins(existing, row)) {
      writes.push(row);
      counts.updated += 1;
    }
  }
  return { writes, counts };
}

/**
 * `DailyHealth`: a live incoming row whose `localDate` matches a live local row with another id merges onto that local
 * row (AC29: later `updatedAt` wins, written under the local id; tie → local). Every other row merges by id.
 * `rekeyed` maps each such incoming id to the local id (whichever row won), so references can follow.
 */
function mergeDailyHealth(
  incoming: readonly DailyHealth[],
  local: readonly DailyHealth[],
): TableMerge<DailyHealth> & { rekeyed: Map<string, string> } {
  const rekeyed = new Map<string, string>();
  const liveLocalByDate = new Map(
    local.filter((row) => row.deletedAt === undefined).map((row) => [row.localDate, row]),
  );
  const byId: DailyHealth[] = [];
  const writes: DailyHealth[] = [];
  const counts: TableCounts = { inserted: 0, updated: 0 };
  for (const row of incoming) {
    const sameDate = row.deletedAt === undefined ? liveLocalByDate.get(row.localDate) : undefined;
    if (sameDate === undefined || sameDate.id === row.id) {
      byId.push(row);
      continue;
    }
    rekeyed.set(row.id, sameDate.id);
    if (incomingWins(sameDate, row)) {
      writes.push({ ...row, id: sameDate.id });
      counts.updated += 1;
    }
  }
  const rest = mergeById(byId, local);
  return {
    writes: [...writes, ...rest.writes],
    counts: { inserted: rest.counts.inserted, updated: counts.updated + rest.counts.updated },
    rekeyed,
  };
}

/** Alerts of a re-keyed check-in point at the local row id (final v1 review SF-2); `updatedAt = now` when changed. */
function remapDailyHealthAlert(alert: Alert, rekeyed: ReadonlyMap<string, string>, now: string): Alert {
  if (alert.relatedType !== 'daily_health') return alert;
  const relatedId = rekeyed.get(alert.relatedId);
  return relatedId === undefined ? alert : { ...alert, relatedId, updatedAt: now };
}

/**
 * Combine: merges the file into `local` (all local rows, tombstones included). Foods and custom symptoms matched by
 * natural key are not inserted and references to them are rewritten (AC30/AC31); a broken merged stage timeline is
 * rebuilt (AC32); duplicate live alerts are soft-deleted (AC33). Rows changed by these steps get `updatedAt = now`.
 */
export function planMerge(envelope: ExportEnvelopeV1, local: LocalTables, now: string): ImportPlan {
  const foodMatches = matchFoods(envelope.tables.foods, local.foods);
  const symptomMap = matchCustomSymptoms(envelope.tables.customSymptoms, local.customSymptoms);
  const incoming: Tables = {
    ...envelope.tables,
    foods: envelope.tables.foods.filter((food) => !foodMatches.idMap.has(food.id)),
    customSymptoms: envelope.tables.customSymptoms.filter((symptom) => !symptomMap.has(symptom.id)),
  };

  const writes = emptyTables();
  const assign = <K extends UserTableName>(name: K, rows: Tables[K][number][]): void => {
    writes[name] = rows as Tables[K];
  };
  const dailyHealth = mergeDailyHealth(incoming.dailyHealth, local.dailyHealth);
  for (const name of USER_TABLE_NAMES) {
    if (name === 'dailyHealth') assign(name, dailyHealth.writes);
    else assign(name, mergeById<Tables[typeof name][number]>(incoming[name], local[name]).writes);
  }

  // Natural-key remaps (AC30/AC31) on the rows being written.
  writes.meals = writes.meals.map((meal) => remapMealFoods(meal, foodMatches.idMap, now));
  writes.goals = writes.goals.map((goal) => remapGoalFood(goal, foodMatches.idMap, now));
  writes.reactions = writes.reactions.map((reaction) => remapReactionSymptom(reaction, symptomMap, now));
  writes.settings = writes.settings.map((settings) => remapHiddenSymptoms(settings, symptomMap, now));
  writes.alerts = writes.alerts.map((alert) => remapDailyHealthAlert(alert, dailyHealth.rekeyed, now));
  const mergedFoods = new Map(overlay(local.foods, writes.foods).map((food) => [food.id, food]));
  const matchedFoodUpdates = [...foodMatches.byLocalId].flatMap(([localId, matched]) => {
    const base = mergedFoods.get(localId);
    const merged = base === undefined ? undefined : mergeMatchedFood(base, matched, now);
    return merged === undefined ? [] : [merged];
  });
  writes.foods = overlay(writes.foods, matchedFoodUpdates);

  // Stage timeline rebuild (AC32) when the merged history breaks the invariants.
  const mergedStages = overlay(local.dietStageEntries, writes.dietStageEntries);
  const stageChanges =
    checkHistoryInvariants(mergedStages, new Date(now)).length > 0 ? rebuildTimeline(mergedStages, now) : [];
  writes.dietStageEntries = overlay(writes.dietStageEntries, stageChanges);

  // Alert dedup (AC33) over the merged live alerts.
  writes.alerts = overlay(writes.alerts, dedupAlerts(overlay(local.alerts, writes.alerts), now));

  const counts = countWrites(writes, local);
  const isNoop = USER_TABLE_NAMES.every((name) => counts[name].inserted === 0 && counts[name].updated === 0);
  return { mode: 'merge', writes, counts, stageAdjustments: stageChanges.length, isNoop };
}

function countWrites(writes: Tables, local: LocalTables): Record<UserTableName, TableCounts> {
  const counts = {} as Record<UserTableName, TableCounts>;
  for (const name of USER_TABLE_NAMES) {
    const localIds = new Set<string>(local[name].map((row) => row.id));
    const rows: readonly { id: string }[] = writes[name];
    const updated = rows.filter((row) => localIds.has(row.id)).length;
    counts[name] = { inserted: rows.length - updated, updated };
  }
  return counts;
}

/** The local rows after applying `writes` (same id → replaced; new id → appended). For previews and tests. */
export function overlay<T extends { id: string }>(local: readonly T[], writes: readonly T[]): T[] {
  const byId = new Map(local.map((row) => [row.id, row]));
  for (const row of writes) byId.set(row.id, row);
  return [...byId.values()];
}

/** Applies a plan's writes to every local table. */
export function applyPlan(local: LocalTables, plan: ImportPlan): LocalTables {
  if (plan.mode === 'replace') return plan.writes;
  const result = emptyTables();
  for (const name of USER_TABLE_NAMES) {
    (result as Record<UserTableName, { id: string }[]>)[name] = overlay<{ id: string }>(local[name], plan.writes[name]);
  }
  return result;
}
