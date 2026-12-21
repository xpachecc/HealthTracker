// Spec 007 T20 (AC21, DATA_MODEL invariant 9): derived fields in a file are recomputed — a wrong `localDate` and stale
// `Meal.foodIds` are replaced; rows of the wrong shape are left for validation.
import { describe, expect, it } from 'vitest';
import golden from '../../test/fixtures/export/v1-006.json';
import { normalize } from './normalize';
import { crossValidate } from './validate';

type Row = Record<string, unknown>;
type Env = { tables: Record<string, Row[]> } & Row;

const clone = (): Env => structuredClone(golden) as unknown as Env;
const first = (env: Env, table: string): Row => {
  const row = env.tables[table]?.[0];
  if (row === undefined) throw new Error(`empty ${table}`);
  return row;
};

describe('normalize (T20)', () => {
  it('leaves a correct file unchanged and does not mutate its input', () => {
    const env = clone();
    const before = structuredClone(env);
    expect(normalize(env)).toEqual(golden);
    expect(env).toEqual(before);
  });

  it('recomputes a wrong meal localDate from eatenAt + tz (late-evening Chicago meal)', () => {
    const env = clone();
    const meal = first(env, 'meals');
    meal.eatenAt = '2026-10-25T03:30:00.000Z'; // 22:30 on Oct 24 in Chicago
    meal.localDate = '2026-10-25';
    expect(first(normalize(env), 'meals').localDate).toBe('2026-10-24');
  });

  it('recomputes a wrong reaction localDate', () => {
    const env = clone();
    first(env, 'reactions').localDate = '1999-01-01';
    expect(first(normalize(env), 'reactions').localDate).toBe(first(clone(), 'reactions').localDate);
  });

  it('recomputes exercise-session localDate from startedAt + tz', () => {
    const env = clone();
    env.tables.exerciseSessions = [
      { id: 'x', startedAt: '2026-11-01T06:30:00.000Z', tz: 'America/Chicago', localDate: 'bad' },
    ];
    expect(first(normalize(env), 'exerciseSessions').localDate).toBe('2026-11-01');
  });

  it('recomputes stale Meal.foodIds (distinct, first-appearance order)', () => {
    const env = clone();
    const meal = first(env, 'meals');
    const items = meal.items as Row[];
    const expected = [...new Set(items.map((item) => item.foodId as string))];
    meal.foodIds = ['0f000000-0000-4000-8000-0000000000ff'];
    expect(first(normalize(env), 'meals').foodIds).toEqual(expected);
  });

  it('the validated envelope carries the recomputed values, not the file values', () => {
    const env = clone();
    first(env, 'meals').foodIds = [];
    first(env, 'meals').localDate = '2000-01-01';
    const result = crossValidate(normalize(env), undefined, 'replace');
    expect(result.errorCount).toBe(0);
    expect(result.envelope?.tables.meals[0]).toMatchObject({
      localDate: first(clone(), 'meals').localDate,
      foodIds: first(clone(), 'meals').foodIds,
    });
  });

  it('leaves rows it cannot derive from (bad instant, bad zone, malformed items, non-objects)', () => {
    const env = clone();
    const meal = first(env, 'meals');
    meal.tz = 'Not/AZone';
    meal.localDate = 'keep';
    meal.items = [...(meal.items as Row[]), 'junk'];
    meal.foodIds = ['stale'];
    first(env, 'reactions').observedAt = 'not-an-instant';
    first(env, 'reactions').localDate = 'keep';
    env.tables.reactions = [...(env.tables.reactions ?? []), 'junk' as unknown as Row];
    const out = normalize(env);
    expect(first(out, 'meals')).toMatchObject({ localDate: 'keep', foodIds: ['stale'] });
    expect(first(out, 'reactions').localDate).toBe('keep');
    expect(out.tables.reactions?.at(-1)).toBe('junk');
  });

  it('passes through envelopes without tables', () => {
    expect(normalize(null)).toBeNull();
    expect(normalize({ tables: 3 })).toEqual({ tables: 3 });
  });
});
