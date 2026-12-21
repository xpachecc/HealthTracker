// Spec 007 T17 (each cross-row error type; problems carry no values; ≤ 100 listed) and T18 (dangling references are
// warnings). Built on the golden v1-006 file (read-only; cloned per test).
import { describe, expect, it } from 'vitest';
import golden from '../../test/fixtures/export/v1-006.json';
import minimal from '../../test/fixtures/export/v1-minimal.json';
import { ExportEnvelopeV1Schema, type ExportEnvelopeV1 } from '../schemas/export-envelope';
import { normalize } from './normalize';
import { IMPORT_RULES, MAX_LISTED_PROBLEMS, crossValidate, type LocalTables } from './validate';

type Row = Record<string, unknown>;
type Env = { tables: Record<string, Row[]> } & Row;

const clone = (): Env => structuredClone(golden) as unknown as Env;
const emptyLocal = (): LocalTables => structuredClone(ExportEnvelopeV1Schema.parse(minimal).tables);
const MEAL_ID = '0f000000-0000-4000-8000-000000000005';

function must<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('fixture row missing');
  return value;
}
function table(env: Env, name: string): Row[] {
  const rows = env.tables[name];
  if (rows === undefined) throw new Error(`no table ${name}`);
  return rows;
}
function first(env: Env, name: string): Row {
  const row = table(env, name)[0];
  if (row === undefined) throw new Error(`empty table ${name}`);
  return row;
}

describe('crossValidate — valid files', () => {
  it('accepts the golden file with no problems and returns the parsed envelope', () => {
    const result = crossValidate(clone(), undefined, 'replace');
    expect(result).toMatchObject({ errors: [], warnings: [], errorCount: 0, warningCount: 0 });
    expect(result.envelope).toEqual(ExportEnvelopeV1Schema.parse(golden));
  });

  it('applies schema defaults in the returned envelope', () => {
    const env = clone();
    delete first(env, 'foods').isFavorite;
    expect(crossValidate(env, undefined, 'replace').envelope?.tables.foods[0]?.isFavorite).toBe(false);
  });
  it('accepts a profile with ostomyTemporary / plannedReversalDate but no ostomy value unchanged (Q-007-7)', () => {
    const env = clone();
    const profile = first(env, 'profile');
    delete profile.ostomy;
    profile.ostomyTemporary = true;
    profile.plannedReversalDate = '2027-02-01';
    const expected = structuredClone(profile);
    const result = crossValidate(normalize(env), undefined, 'replace');
    expect(result.errorCount).toBe(0);
    expect(result.envelope?.tables.profile).toEqual([expected]);
  });
});

describe('crossValidate — errors (T17)', () => {
  it('reports a Zod failure with table, row id, path and rule', () => {
    const env = clone();
    first(env, 'reactions').severity = 11;
    const { errors, envelope } = crossValidate(env, undefined, 'replace');
    expect(errors).toEqual([
      { table: 'reactions', rowId: '0f000000-0000-4000-8000-000000000011', path: 'severity', rule: 'too_big' },
    ]);
    expect(envelope).toBeUndefined();
  });

  it('reports a schema refinement by its stable issue code', () => {
    const env = clone();
    const entry = first(env, 'dietStageEntries');
    entry.endedAt = entry.startedAt;
    expect(crossValidate(env, undefined, 'replace').errors).toContainEqual({
      table: 'dietStageEntries',
      rowId: '0f000000-0000-4000-8000-000000000001',
      path: 'endedAt',
      rule: 'dietStage.endedAt.notAfterStart',
    });
  });

  it('reports each unknown field (strict validation, Q-007-2)', () => {
    const env = clone();
    first(env, 'meals').extraField = 'x';
    must((first(env, 'meals').items as Row[])[0]).legacy = 1;
    expect(crossValidate(env, undefined, 'replace').errors).toEqual([
      { table: 'meals', rowId: MEAL_ID, path: 'items.0.legacy', rule: 'unrecognized_keys' },
      { table: 'meals', rowId: MEAL_ID, path: 'extraField', rule: 'unrecognized_keys' },
    ]);
  });

  it('reports a duplicate id within a table', () => {
    const env = clone();
    table(env, 'foods').push({ ...first(env, 'foods') });
    const { errors } = crossValidate(env, undefined, 'replace');
    expect(errors).toEqual([
      { table: 'foods', rowId: first(env, 'foods').id, path: 'id', rule: IMPORT_RULES.duplicateId },
    ]);
  });

  it('reports more than one live DailyHealth per localDate, ignoring tombstones', () => {
    const env = clone();
    const rows = table(env, 'dailyHealth');
    const dup = { ...rows[0], id: '0f000000-0000-4000-8000-0000000000aa' };
    const tomb = { ...rows[0], id: '0f000000-0000-4000-8000-0000000000ab', deletedAt: '2026-10-24T01:00:00.000Z' };
    rows.push(tomb, dup);
    expect(crossValidate(env, undefined, 'replace').errors).toEqual([
      { table: 'dailyHealth', rowId: dup.id, path: 'localDate', rule: IMPORT_RULES.dailyHealthOnePerDate },
    ]);
  });

  it('reports more than one open live DietStageEntry', () => {
    const env = clone();
    const rows = table(env, 'dietStageEntries');
    const second = { ...rows[0], id: '0f000000-0000-4000-8000-0000000000ac', startedAt: '2026-10-20T05:00:00.000Z' };
    rows.push(second);
    const errors = crossValidate(env, undefined, 'replace').errors;
    expect(errors).toEqual([
      { table: 'dietStageEntries', rowId: rows[0]?.id, path: 'endedAt', rule: IMPORT_RULES.dietStageOneOpen },
      { table: 'dietStageEntries', rowId: second.id, path: 'endedAt', rule: IMPORT_RULES.dietStageOneOpen },
    ]);
  });

  it('accepts one open entry plus open tombstones', () => {
    const env = clone();
    const rows = table(env, 'dietStageEntries');
    rows.push({ ...rows[0], id: '0f000000-0000-4000-8000-0000000000ad', deletedAt: '2026-10-20T05:00:00.000Z' });
    expect(crossValidate(env, undefined, 'replace').errorCount).toBe(0);
  });

  it('reports a MealItem.foodId missing from the file foods (replace)', () => {
    const env = clone();
    const referenced = (first(env, 'meals').items as Row[])[0]?.foodId;
    env.tables.foods = table(env, 'foods').filter((food) => food.id !== referenced);
    const errors = crossValidate(env, undefined, 'replace').errors;
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ table: 'meals', rowId: MEAL_ID, rule: IMPORT_RULES.foodMissing });
    expect(errors[0]?.path).toMatch(/^items\.\d+\.foodId$/);
  });

  it('accepts a foodId found only in local foods in merge mode, not in replace mode', () => {
    const env = clone();
    const referenced = (first(env, 'meals').items as Row[])[0]?.foodId;
    const missing = must(table(env, 'foods').find((food) => food.id === referenced));
    env.tables.foods = table(env, 'foods').filter((food) => food !== missing);
    const local = emptyLocal();
    local.foods = [ExportEnvelopeV1Schema.shape.tables.shape.foods.element.parse(missing)];
    const referencing = (first(env, 'meals').items as Row[]).some((item) => item.foodId === missing.id);
    expect(referencing).toBe(true);
    expect(crossValidate(env, local, 'merge').errorCount).toBe(0);
    expect(crossValidate(env, local, 'replace').errorCount).toBe(1);
  });

  it('counts tombstoned foods as present', () => {
    const env = clone();
    for (const food of table(env, 'foods')) food.deletedAt = '2026-10-24T20:00:00.000Z';
    expect(crossValidate(env, undefined, 'replace').errorCount).toBe(0);
  });

  it('reports a singleton with a wrong id once, as singleton_id', () => {
    const env = clone();
    first(env, 'settings').id = 'settings-2';
    first(env, 'profile').id = '0f000000-0000-4000-8000-0000000000ae';
    expect(crossValidate(env, undefined, 'replace').errors).toEqual([
      { table: 'profile', rowId: '0f000000-0000-4000-8000-0000000000ae', path: 'id', rule: IMPORT_RULES.singletonId },
      { table: 'settings', path: 'id', rule: IMPORT_RULES.singletonId },
    ]);
  });

  it('reports envelope problems: header field, missing table, unknown table, non-array table', () => {
    const env = clone();
    env.appVersion = '';
    delete env.tables.goals;
    env.tables.drafts = [];
    (env.tables as Record<string, unknown>).alerts = {};
    expect(crossValidate(env, undefined, 'replace').errors).toEqual([
      { table: 'envelope', path: 'appVersion', rule: 'too_small' },
      { table: 'envelope', path: 'tables.goals', rule: IMPORT_RULES.missingTable },
      { table: 'envelope', path: 'tables.alerts', rule: 'invalid_type' },
      { table: 'envelope', path: 'tables.drafts', rule: IMPORT_RULES.unknownTable },
    ]);
  });

  it('reports a non-object envelope, tables or row', () => {
    expect(crossValidate(null, undefined, 'replace').errors).toEqual([
      { table: 'envelope', path: '', rule: 'invalid_type' },
    ]);
    const env = clone();
    (env as Row).tables = [];
    expect(crossValidate(env, undefined, 'replace').errors).toContainEqual({
      table: 'envelope',
      path: 'tables',
      rule: 'invalid_type',
    });
    const withRow = clone();
    (withRow.tables.foods as unknown[]).push('text');
    expect(crossValidate(withRow, undefined, 'replace').errors).toEqual([
      { table: 'foods', path: '', rule: 'invalid_type' },
    ]);
  });

  it('never lists a malformed row id (it may be arbitrary text)', () => {
    const env = clone();
    first(env, 'foods').id = 'my secret note';
    const [error] = crossValidate(env, undefined, 'replace').errors;
    expect(error).toEqual({ table: 'foods', path: 'id', rule: 'invalid_string' });
  });

  it('lists at most 100 problems and counts them all', () => {
    const env = clone();
    for (let i = 0; i < 150; i += 1) table(env, 'customSymptoms').push({ broken: i });
    const { errors, errorCount } = crossValidate(env, undefined, 'replace');
    expect(errors).toHaveLength(MAX_LISTED_PROBLEMS);
    expect(errorCount).toBeGreaterThan(150);
  });

  it('serialized problems contain no field values', () => {
    const env = clone();
    const secrets = ['Tummy rumble after soup', 'Dr. Example 555-0100', 'NotAZone/Secret', 'bogus_meal_kind'];
    first(env, 'reactions').notes = `${secrets[0]}${'x'.repeat(2100)}`;
    first(env, 'profile').careTeam = [{ id: 'not-a-uuid', name: secrets[1], role: 'surgeon', phone: 5 }];
    first(env, 'meals').tz = secrets[2];
    first(env, 'meals').mealType = secrets[3];
    first(env, 'foods').unexpected = secrets[1];
    const result = crossValidate(env, undefined, 'replace');
    expect(result.errorCount).toBeGreaterThan(4);
    const serialized = JSON.stringify(result);
    for (const secret of secrets) expect(serialized).not.toContain(secret);
    for (const problem of result.errors)
      expect(Object.keys(problem).sort()).toEqual(expect.arrayContaining(['path', 'rule', 'table']));
  });
});

describe('crossValidate — warnings (T18)', () => {
  it('dangling reaction mealIds and alert relatedIds are warnings and do not block', () => {
    const env = clone();
    const reaction = first(env, 'reactions');
    reaction.mealIds = [MEAL_ID, '0f000000-0000-4000-8000-0000000000af'];
    const alerts = table(env, 'alerts');
    const itemAlert = must(alerts.find((a) => a.relatedType === 'meal_item'));
    const checkInAlert = must(alerts.find((a) => a.relatedType === 'daily_health'));
    itemAlert.relatedId = '0f000000-0000-4000-8000-0000000000b0';
    checkInAlert.relatedId = '0f000000-0000-4000-8000-0000000000b1';

    const result = crossValidate(env, undefined, 'replace');
    expect(result.errorCount).toBe(0);
    expect(result.envelope).toBeDefined();
    expect(result.warnings).toEqual([
      { table: 'reactions', rowId: reaction.id, path: 'mealIds.1', rule: IMPORT_RULES.danglingMealRef },
      { table: 'alerts', rowId: itemAlert.id, path: 'relatedId', rule: IMPORT_RULES.danglingRelatedRef },
      { table: 'alerts', rowId: checkInAlert.id, path: 'relatedId', rule: IMPORT_RULES.danglingRelatedRef },
    ]);
    expect(result.warningCount).toBe(3);
  });

  it('references to tombstoned rows are not dangling', () => {
    const env = clone();
    first(env, 'meals').deletedAt = '2026-10-24T20:00:00.000Z';
    expect(crossValidate(env, undefined, 'replace').warnings).toEqual([]);
  });

  it('merge mode resolves references against local rows too', () => {
    const env = clone();
    const meal = first(env, 'meals');
    env.tables.meals = [];
    env.tables.alerts = table(env, 'alerts').filter((a) => a.relatedType !== 'meal_item');
    const local: LocalTables = {
      ...emptyLocal(),
      meals: [ExportEnvelopeV1Schema.shape.tables.shape.meals.element.parse(meal)],
    };
    expect(crossValidate(env, local, 'replace').warningCount).toBe(3);
    expect(crossValidate(env, local, 'merge').warningCount).toBe(0);
  });

  it('day alerts point at a date and are never dangling', () => {
    const env = clone();
    const alert = first(env, 'alerts');
    alert.relatedType = 'day';
    alert.relatedId = '2026-10-24';
    delete alert.relatedParentId;
    expect(crossValidate(env, undefined, 'replace').warnings).toEqual([]);
  });
});

// Type-level guard: the returned envelope is the current envelope type.
export type _EnvelopeType =
  NonNullable<ReturnType<typeof crossValidate>['envelope']> extends ExportEnvelopeV1 ? true : never;
