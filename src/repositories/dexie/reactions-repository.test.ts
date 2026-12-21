// Spec 005 C1: reactions queries (by day, between, by meal, group) and custom symptoms by nameKey; tombstones excluded.
import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HealthDb } from '../../db/database';
import type { Reaction, ReactionInput } from '../../domain/schemas/reaction';
import { buildCustomSymptom } from '../../test/factories/custom-symptom';
import { buildReaction } from '../../test/factories/reaction';
import { FixedClock } from '../../test/utils/FixedClock';
import type { EntityInput } from '../types';
import { DexieCustomSymptomsRepository } from './custom-symptoms-repository';
import { DexieReactionsRepository } from './reactions-repository';

const DEVICE_ID = '11111111-1111-4111-8111-111111111111';
const T0 = '2026-10-24T19:00:00.000Z';
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const MEAL_A = id(901);
const MEAL_B = id(902);
const GROUP = id(800);
let counter = 0;
let db: HealthDb;
let repo: DexieReactionsRepository;
let customs: DexieCustomSymptomsRepository;

beforeEach(async () => {
  db = new HealthDb(`test-reactions-${counter++}`);
  await db.open();
  const clock = new FixedClock(T0, 'America/Chicago');
  repo = new DexieReactionsRepository({ db, clock, deviceId: DEVICE_ID });
  customs = new DexieCustomSymptomsRepository({ db, clock, deviceId: DEVICE_ID });
});

afterEach(async () => {
  db.close();
  await Dexie.delete(db.name);
});

function input(n: number, observedAt: string, extra: Partial<ReactionInput> = {}): EntityInput<Reaction> {
  const row: Record<string, unknown> = { ...buildReaction({ id: id(n), observedAt, mealIds: [MEAL_A], ...extra }) };
  for (const key of ['createdAt', 'updatedAt', 'tz', 'schemaVersion']) delete row[key];
  return row as EntityInput<Reaction>;
}

describe('DexieReactionsRepository (spec 005 C1)', () => {
  beforeEach(async () => {
    await repo.put(input(1, '2026-10-24T18:55:00.000Z', { entryGroupId: GROUP }));
    await repo.put(
      input(2, '2026-10-24T18:55:00.000Z', {
        entryGroupId: GROUP,
        symptomCode: 'lower_gi.gas',
        mealIds: [MEAL_A, MEAL_B],
      }),
    );
    await repo.put(input(3, '2026-10-24T14:00:00.000Z', { mealIds: [MEAL_B] }));
    await repo.put(input(4, '2026-10-23T22:00:00.000Z', { localDate: '2026-10-23' }));
    await repo.put(
      input(5, '2026-10-24T16:00:00.000Z', { mealIds: [], notFoodRelated: true, onsetMinutes: undefined }),
    );
    await repo.softDelete(id(3));
  });

  it('round-trips the row with metadata stamped', async () => {
    const saved = await repo.get(id(1));
    expect(saved).toMatchObject({ id: id(1), entryGroupId: GROUP, tz: 'America/Chicago', updatedAt: T0 });
  });

  it('listByLocalDate: live rows of that day, oldest first', async () => {
    expect((await repo.listByLocalDate('2026-10-24')).map((r) => r.id)).toEqual([id(5), id(1), id(2)]);
    expect((await repo.listByLocalDate('2026-10-24', { includeDeleted: true })).map((r) => r.id)).toEqual([
      id(3),
      id(5),
      id(1),
      id(2),
    ]);
  });

  it('listBetween: inclusive bounds on observedAt', async () => {
    const ids = async (from: string, to: string) => (await repo.listBetween(from, to)).map((r) => r.id).sort();
    expect(await ids('2026-10-23T22:00:00.000Z', '2026-10-24T16:00:00.000Z')).toEqual([id(4), id(5)]);
    expect(await ids('2026-10-23T22:00:00.001Z', '2026-10-24T18:55:00.000Z')).toEqual([id(1), id(2), id(5)]);
  });

  it('listByMeal: reactions listing the meal (multiEntry), live only', async () => {
    expect((await repo.listByMeal(MEAL_A)).map((r) => r.id)).toEqual([id(4), id(1), id(2)]);
    expect((await repo.listByMeal(MEAL_B)).map((r) => r.id)).toEqual([id(2)]);
    expect((await repo.listByMeal(MEAL_B, { includeDeleted: true })).map((r) => r.id)).toEqual([id(3), id(2)]);
  });

  it('listGroup: same observedAt and entryGroupId; deleted members only on request', async () => {
    await repo.put(input(6, '2026-10-24T18:55:00.000Z')); // same instant, no group
    expect((await repo.listGroup(GROUP, '2026-10-24T18:55:00.000Z')).map((r) => r.id).sort()).toEqual([id(1), id(2)]);
    await repo.softDelete(id(2));
    expect((await repo.listGroup(GROUP, '2026-10-24T18:55:00.000Z')).map((r) => r.id)).toEqual([id(1)]);
    expect(
      (await repo.listGroup(GROUP, '2026-10-24T18:55:00.000Z', { includeDeleted: true })).map((r) => r.id).sort(),
    ).toEqual([id(1), id(2)]);
    expect(await repo.listGroup(GROUP, '2026-10-24T18:55:00.001Z')).toEqual([]);
  });

  it('rejects an invalid link state on write (schema refinements)', async () => {
    await expect(repo.put({ ...input(7, T0), mealIds: [] })).rejects.toThrow();
    expect(await repo.get(id(7))).toBeUndefined();
  });
});

describe('DexieCustomSymptomsRepository.findByNameKey', () => {
  it('finds the live symptom with the key; deleted rows are ignored', async () => {
    const row: Record<string, unknown> = { ...buildCustomSymptom({ id: id(10) }) };
    for (const key of ['createdAt', 'updatedAt', 'tz', 'schemaVersion']) delete row[key];
    await customs.put(row as never);
    expect((await customs.findByNameKey('gurgling'))?.id).toBe(id(10));
    expect(await customs.findByNameKey('bloating')).toBeUndefined();
    await customs.softDelete(id(10));
    expect(await customs.findByNameKey('gurgling')).toBeUndefined();
  });
});
