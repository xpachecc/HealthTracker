// Import step 4 (spec 007 B3, AC21, DATA_MODEL invariant 9): derived fields in a file are never trusted. Recomputes
// `localDate` from (instant, tz) for meals, reactions and exercise sessions, and `Meal.foodIds` from the items. Pure and
// total: runs before validation, so rows of the wrong shape are left untouched for `crossValidate` to report. Strips
// nothing.
import { localDateOf } from '../dates/local-date';
import { mealFoodIds } from '../meals/derive';

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Timed tables and the instant field their `localDate` derives from (ADR-0008). */
const TIMED_TABLES = { meals: 'eatenAt', reactions: 'observedAt', exerciseSessions: 'startedAt' } as const;

function withLocalDate(row: UnknownRecord, instantField: string): UnknownRecord {
  const instant = row[instantField];
  const tz = row.tz;
  if (typeof instant !== 'string' || typeof tz !== 'string') return row;
  try {
    return { ...row, localDate: localDateOf(instant, tz) };
  } catch {
    return row; // invalid instant or zone: left for validation to report
  }
}

function withFoodIds(row: UnknownRecord): UnknownRecord {
  const items = row.items;
  if (!Array.isArray(items)) return row;
  const foodIds: string[] = [];
  for (const item of items) {
    if (!isRecord(item) || typeof item.foodId !== 'string') return row;
    foodIds.push(item.foodId);
  }
  return { ...row, foodIds: mealFoodIds(foodIds.map((foodId) => ({ foodId }))) };
}

function normalizeRows(rows: unknown, fix: (row: UnknownRecord) => UnknownRecord): unknown {
  if (!Array.isArray(rows)) return rows;
  return rows.map((row: unknown) => (isRecord(row) ? fix(row) : row));
}

/** Returns a copy of `envelope` with derived fields recomputed; the input is not mutated. */
export function normalize<T>(envelope: T): T {
  if (!isRecord(envelope) || !isRecord(envelope.tables)) return envelope;
  const tables: UnknownRecord = { ...envelope.tables };
  for (const [table, instantField] of Object.entries(TIMED_TABLES)) {
    if (!(table in tables)) continue;
    tables[table] = normalizeRows(tables[table], (row) => {
      const dated = withLocalDate(row, instantField);
      return table === 'meals' ? withFoodIds(dated) : dated;
    });
  }
  return { ...envelope, tables } as T;
}
