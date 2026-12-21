// Import step 5 (spec 007 B3, AC18/AC19): strict per-row Zod validation plus cross-row checks. Any error stops the
// import; warnings (dangling references readers tolerate) are shown but don't block. Problems carry table, row id,
// field path and a rule code only — never field values (spec 007 §Safety & privacy). Pure.
import type { z } from 'zod';
import { Uuid } from '../schemas/common';
import {
  ExportEnvelopeV1Schema,
  USER_TABLE_NAMES,
  type ExportEnvelopeV1,
  type UserTableName,
} from '../schemas/export-envelope';
import { PATIENT_PROFILE_ID } from '../schemas/patient-profile';
import { SETTINGS_ID } from '../schemas/settings';

export type ImportMode = 'replace' | 'merge';

/** Envelope-level problems (header fields, missing/unknown tables) use `'envelope'`. */
export type ImportProblemTable = UserTableName | 'envelope';

export interface ImportProblem {
  table: ImportProblemTable;
  rowId?: string;
  /** Dot-joined field path inside the row (array indexes included), e.g. `items.0.foodId`. */
  path: string;
  /** Zod issue code, a schema's stable issue code (custom rules), or one of `IMPORT_RULES`. */
  rule: string;
}

/** Cross-row rule codes (stable; rendered by the data-transfer feature). */
export const IMPORT_RULES = {
  missingTable: 'missing_table',
  unknownTable: 'unknown_table',
  duplicateId: 'duplicate_id',
  dailyHealthOnePerDate: 'daily_health_one_live_per_date',
  dietStageOneOpen: 'diet_stage_one_open',
  foodMissing: 'food_missing',
  singletonId: 'singleton_id',
  danglingMealRef: 'dangling_meal_ref',
  danglingRelatedRef: 'dangling_related_ref',
} as const;

/** At most this many problems of each kind are listed; the totals are counted separately. */
export const MAX_LISTED_PROBLEMS = 100;

/** All rows of every user table currently on the device, tombstones included. */
export type LocalTables = ExportEnvelopeV1['tables'];

export interface CrossValidationResult {
  errors: ImportProblem[];
  warnings: ImportProblem[];
  errorCount: number;
  warningCount: number;
  /** The parsed envelope (Zod defaults applied); present only when there are no errors. */
  envelope?: ExportEnvelopeV1;
}

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isLive = (row: UnknownRecord): boolean => row.deletedAt === undefined;

const SINGLETON_IDS: Partial<Record<UserTableName, string>> = {
  profile: PATIENT_PROFILE_ID,
  settings: SETTINGS_ID,
};

const ROW_SCHEMAS = ExportEnvelopeV1Schema.shape.tables.shape;
const HeaderSchema = ExportEnvelopeV1Schema.omit({ tables: true });

/** A row id is listed only when it has the shape of an id (never arbitrary text from a hand-edited file). */
function safeRowId(row: UnknownRecord, table: UserTableName): string | undefined {
  const id = row.id;
  if (typeof id !== 'string') return undefined;
  if (id === SINGLETON_IDS[table] || Uuid.safeParse(id).success) return id;
  return undefined;
}

function issueProblems(issue: z.ZodIssue, table: ImportProblemTable, rowId: string | undefined): ImportProblem[] {
  const base = (path: (string | number)[], rule: string): ImportProblem =>
    rowId === undefined ? { table, path: path.join('.'), rule } : { table, rowId, path: path.join('.'), rule };
  if (issue.code === 'unrecognized_keys') return issue.keys.map((key) => base([...issue.path, key], issue.code));
  // Custom refinements in domain/schemas use stable issue codes as their message (ADR-0013); other issues use the code.
  return [base(issue.path, issue.code === 'custom' ? issue.message : issue.code)];
}

class ProblemList {
  readonly listed: ImportProblem[] = [];
  count = 0;

  add(problem: ImportProblem): void {
    this.count += 1;
    if (this.listed.length < MAX_LISTED_PROBLEMS) this.listed.push(problem);
  }
}

function rowsOf(tables: UnknownRecord, table: UserTableName): UnknownRecord[] {
  const rows = tables[table];
  return Array.isArray(rows) ? rows.filter(isRecord) : [];
}

function idSet(...rowLists: readonly (readonly { id?: unknown }[])[]): Set<string> {
  const ids = new Set<string>();
  for (const rows of rowLists) for (const row of rows) if (typeof row.id === 'string') ids.add(row.id);
  return ids;
}

function mealItemIds(...mealLists: readonly (readonly UnknownRecord[])[]): Set<string> {
  const ids = new Set<string>();
  for (const meals of mealLists) {
    for (const meal of meals) {
      if (!Array.isArray(meal.items)) continue;
      for (const item of meal.items) if (isRecord(item) && typeof item.id === 'string') ids.add(item.id);
    }
  }
  return ids;
}

function validateHeader(envelope: UnknownRecord, errors: ProblemList): void {
  const { tables: _tables, ...header } = envelope;
  void _tables;
  const result = HeaderSchema.safeParse(header);
  if (!result.success)
    for (const issue of result.error.issues) issueProblems(issue, 'envelope', undefined).forEach((p) => errors.add(p));
}

function validateTableSet(tables: UnknownRecord, errors: ProblemList): void {
  for (const table of USER_TABLE_NAMES) {
    if (!(table in tables)) errors.add({ table: 'envelope', path: `tables.${table}`, rule: IMPORT_RULES.missingTable });
    else if (!Array.isArray(tables[table]))
      errors.add({ table: 'envelope', path: `tables.${table}`, rule: 'invalid_type' });
  }
  for (const key of Object.keys(tables)) {
    if (!(USER_TABLE_NAMES as readonly string[]).includes(key)) {
      errors.add({ table: 'envelope', path: `tables.${key}`, rule: IMPORT_RULES.unknownTable });
    }
  }
}

function validateRows(tables: UnknownRecord, table: UserTableName, errors: ProblemList): void {
  const rows = tables[table];
  if (!Array.isArray(rows)) return;
  const schema: z.ZodTypeAny = ROW_SCHEMAS[table].element;
  const seen = new Set<string>();
  const singletonId = SINGLETON_IDS[table];
  rows.forEach((raw: unknown) => {
    if (!isRecord(raw)) {
      errors.add({ table, path: '', rule: 'invalid_type' });
      return;
    }
    const rowId = safeRowId(raw, table);
    if (singletonId !== undefined && raw.id !== singletonId) {
      errors.add(
        rowId === undefined
          ? { table, path: 'id', rule: IMPORT_RULES.singletonId }
          : { table, rowId, path: 'id', rule: IMPORT_RULES.singletonId },
      );
    }
    const result = schema.safeParse(raw);
    if (!result.success) {
      for (const issue of result.error.issues) {
        // The fixed-id literal on singletons is reported once, as `singleton_id`, above.
        if (singletonId !== undefined && issue.path.length === 1 && issue.path[0] === 'id') continue;
        issueProblems(issue, table, rowId).forEach((p) => errors.add(p));
      }
    }
    if (typeof raw.id === 'string') {
      if (seen.has(raw.id)) {
        errors.add(
          rowId === undefined
            ? { table, path: 'id', rule: IMPORT_RULES.duplicateId }
            : { table, rowId, path: 'id', rule: IMPORT_RULES.duplicateId },
        );
      }
      seen.add(raw.id);
    }
  });
}

function problem(table: UserTableName, row: UnknownRecord, path: string, rule: string): ImportProblem {
  const rowId = safeRowId(row, table);
  return rowId === undefined ? { table, path, rule } : { table, rowId, path, rule };
}

function validateDailyHealthDates(tables: UnknownRecord, errors: ProblemList): void {
  const dates = new Set<string>();
  for (const row of rowsOf(tables, 'dailyHealth').filter(isLive)) {
    if (typeof row.localDate !== 'string') continue;
    if (dates.has(row.localDate))
      errors.add(problem('dailyHealth', row, 'localDate', IMPORT_RULES.dailyHealthOnePerDate));
    dates.add(row.localDate);
  }
}

function validateOpenStages(tables: UnknownRecord, errors: ProblemList): void {
  const open = rowsOf(tables, 'dietStageEntries').filter((row) => isLive(row) && row.endedAt === undefined);
  if (open.length > 1)
    for (const row of open) errors.add(problem('dietStageEntries', row, 'endedAt', IMPORT_RULES.dietStageOneOpen));
}

function validateMealFoods(tables: UnknownRecord, knownFoods: Set<string>, errors: ProblemList): void {
  for (const meal of rowsOf(tables, 'meals')) {
    if (!Array.isArray(meal.items)) continue;
    meal.items.forEach((item: unknown, index) => {
      if (isRecord(item) && typeof item.foodId === 'string' && !knownFoods.has(item.foodId)) {
        errors.add(problem('meals', meal, `items.${index}.foodId`, IMPORT_RULES.foodMissing));
      }
    });
  }
}

const RELATED_TABLES = {
  meal: 'meals',
  reaction: 'reactions',
  daily_health: 'dailyHealth',
  exercise_session: 'exerciseSessions',
} as const satisfies Partial<Record<string, UserTableName>>;

function collectWarnings(tables: UnknownRecord, local: LocalTables | undefined, warnings: ProblemList): void {
  const fileMeals = rowsOf(tables, 'meals');
  const mealIds = idSet(fileMeals, local?.meals ?? []);
  for (const reaction of rowsOf(tables, 'reactions')) {
    if (!Array.isArray(reaction.mealIds)) continue;
    reaction.mealIds.forEach((mealId: unknown, index) => {
      if (typeof mealId === 'string' && !mealIds.has(mealId)) {
        warnings.add(problem('reactions', reaction, `mealIds.${index}`, IMPORT_RULES.danglingMealRef));
      }
    });
  }

  const itemIds = mealItemIds(fileMeals, local?.meals ?? []);
  const targets: Record<string, Set<string>> = { meal_item: itemIds };
  for (const [relatedType, table] of Object.entries(RELATED_TABLES)) {
    targets[relatedType] = idSet(rowsOf(tables, table), local?.[table] ?? []);
  }
  for (const alert of rowsOf(tables, 'alerts')) {
    if (typeof alert.relatedType !== 'string' || typeof alert.relatedId !== 'string') continue;
    const known = targets[alert.relatedType]; // `day` alerts point at a date, not a row
    if (known !== undefined && !known.has(alert.relatedId)) {
      warnings.add(problem('alerts', alert, 'relatedId', IMPORT_RULES.danglingRelatedRef));
    }
  }
}

/**
 * Validates a normalized, upgraded envelope. `local` (all local rows) widens the food and reference look-ups in merge
 * mode: a `MealItem.foodId` must exist in the file's foods (replace) or in file ∪ local foods (merge).
 */
export function crossValidate(
  envelope: unknown,
  local: LocalTables | undefined,
  mode: ImportMode,
): CrossValidationResult {
  const errors = new ProblemList();
  const warnings = new ProblemList();
  const finish = (): CrossValidationResult => ({
    errors: errors.listed,
    warnings: warnings.listed,
    errorCount: errors.count,
    warningCount: warnings.count,
  });

  if (!isRecord(envelope)) {
    errors.add({ table: 'envelope', path: '', rule: 'invalid_type' });
    return finish();
  }
  validateHeader(envelope, errors);
  const tables = envelope.tables;
  if (!isRecord(tables)) {
    errors.add({ table: 'envelope', path: 'tables', rule: 'invalid_type' });
    return finish();
  }
  validateTableSet(tables, errors);
  for (const table of USER_TABLE_NAMES) validateRows(tables, table, errors);
  validateDailyHealthDates(tables, errors);
  validateOpenStages(tables, errors);
  const scopeLocal = mode === 'merge' ? local : undefined;
  validateMealFoods(tables, idSet(rowsOf(tables, 'foods'), scopeLocal?.foods ?? []), errors);
  collectWarnings(tables, scopeLocal, warnings);

  const result = finish();
  if (result.errorCount > 0) return result;
  const parsed = ExportEnvelopeV1Schema.safeParse(envelope);
  if (!parsed.success) {
    // Unreachable when the checks above mirror the schema; kept so an unvalidated envelope can never be returned.
    return { ...result, errors: [{ table: 'envelope', path: '', rule: 'invalid' }], errorCount: 1 };
  }
  return { ...result, envelope: parsed.data };
}
