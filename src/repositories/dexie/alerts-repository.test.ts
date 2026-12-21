// Spec 004 alerts repository: lookups by related entry, unread, by meal; tombstones excluded by default.
import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HealthDb } from '../../db/database';
import type { Alert } from '../../domain/schemas/alert';
import { buildAlert } from '../../test/factories/alert';
import { FixedClock } from '../../test/utils/FixedClock';
import type { EntityInput } from '../types';
import { DexieAlertsRepository } from './alerts-repository';

const DEVICE_ID = '11111111-1111-4111-8111-111111111111';
const T0 = '2026-10-24T13:05:00.000Z';
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const MEAL = id(500);
const OTHER_MEAL = id(501);
let counter = 0;
let db: HealthDb;
let clock: FixedClock;
let repo: DexieAlertsRepository;

beforeEach(async () => {
  db = new HealthDb(`test-alerts-${counter++}`);
  await db.open();
  clock = new FixedClock(T0, 'America/Chicago');
  repo = new DexieAlertsRepository({ db, clock, deviceId: DEVICE_ID });
});

afterEach(async () => {
  db.close();
  await Dexie.delete(db.name);
});

function alert(n: number, overrides: Partial<EntityInput<Alert>> = {}): EntityInput<Alert> {
  const row: Record<string, unknown> = {
    ...buildAlert({
      id: id(n),
      relatedId: id(100 + n),
      relatedParentId: MEAL,
      dedupKey: `stage:${id(100 + n)}:stage.earliest_after_current`,
    }),
    ...overrides,
  };
  for (const key of ['createdAt', 'updatedAt', 'tz', 'schemaVersion']) delete row[key];
  return row as EntityInput<Alert>;
}

describe('DexieAlertsRepository', () => {
  beforeEach(async () => {
    await repo.put(alert(1));
    await repo.put(alert(2, { status: 'read', readAt: T0 }));
    await repo.put(alert(3, { relatedParentId: OTHER_MEAL }));
    await repo.put(alert(4));
    await repo.softDelete(id(4));
    await repo.put(alert(5, { relatedType: 'meal', relatedId: MEAL, relatedParentId: undefined }));
  });

  it('listForRelated uses [relatedType+relatedId]', async () => {
    expect((await repo.listForRelated('meal_item', id(101))).map((a) => a.id)).toEqual([id(1)]);
    expect(await repo.listForRelated('meal_item', id(104))).toEqual([]);
    expect((await repo.listForRelated('meal_item', id(104), { includeDeleted: true })).map((a) => a.id)).toEqual([
      id(4),
    ]);
  });

  it('listUnread: live unread only', async () => {
    expect((await repo.listUnread()).map((a) => a.id).sort()).toEqual([id(1), id(3), id(5)]);
  });

  // Review 004 S-1: looked up by the meal's own item ids on [relatedType+relatedId] (no scan of every item alert).
  const meal = { id: MEAL, items: [1, 2, 4].map((n) => ({ id: id(100 + n) })) };
  const otherMeal = { id: OTHER_MEAL, items: [{ id: id(103) }] };

  it("listForMeal: the meal alert and its items' alerts, by the item ids", async () => {
    expect((await repo.listForMeal(meal)).map((a) => a.id).sort()).toEqual([id(1), id(2), id(5)]);
    expect((await repo.listForMeal(meal, { includeDeleted: true })).map((a) => a.id).sort()).toEqual([
      id(1),
      id(2),
      id(4),
      id(5),
    ]);
    expect((await repo.listForMeal(otherMeal)).map((a) => a.id)).toEqual([id(3)]);
  });

  it('listForMeal reads only the rows of those items (no range scan)', async () => {
    const reads: unknown[] = [];
    const proto = Object.getPrototypeOf(db.alerts.toCollection()) as { filter: (...args: unknown[]) => unknown };
    const original = proto.filter;
    proto.filter = function (this: unknown, ...args: unknown[]) {
      reads.push(args);
      return original.apply(this, args);
    };
    try {
      await repo.listForMeal(meal);
    } finally {
      proto.filter = original;
    }
    expect(reads).toEqual([]);
  });
});

describe('findLiveByDedupKey (spec 005 AC30)', () => {
  const redFlag = (n: number, dedupKey: string, extra: Partial<EntityInput<Alert>> = {}) =>
    alert(n, {
      kind: 'red_flag',
      source: 'static',
      message: 'Noted: bleeding. Consider mentioning it to your care team.',
      messageKey: 'redflag.bleeding',
      messageParams: {},
      relatedType: 'reaction',
      relatedId: id(300 + n),
      relatedParentId: undefined,
      stageCode: undefined,
      ruleId: 'redflag.bleeding',
      refinementStatus: undefined,
      dedupKey,
      ...extra,
    });

  it('finds the live red flag with the key, read or unread; ignores deleted rows, other keys and stage notes', async () => {
    await repo.put(redFlag(10, 'redflag.bleeding:2026-10-23'));
    await repo.put(redFlag(11, 'redflag.bleeding:2026-10-24', { status: 'read', readAt: T0 }));
    await repo.put(redFlag(12, 'redflag.fever:2026-10-24'));
    await repo.softDelete(id(12));
    expect((await repo.findLiveByDedupKey('redflag.bleeding:2026-10-24'))?.id).toBe(id(11));
    expect((await repo.findLiveByDedupKey('redflag.bleeding:2026-10-23'))?.id).toBe(id(10));
    expect(await repo.findLiveByDedupKey('redflag.fever:2026-10-24')).toBeUndefined();
    expect(await repo.findLiveByDedupKey(`stage:${id(101)}:stage.earliest_after_current`)).toBeUndefined();
  });
});

describe('listUnreadRedFlags (spec 005 AC29)', () => {
  it('live unread red flags only, oldest first', async () => {
    const flag = (n: number, extra: Partial<EntityInput<Alert>> = {}) =>
      alert(n, {
        kind: 'red_flag',
        source: 'static',
        message: 'Noted: fever. Consider mentioning it to your care team.',
        messageKey: 'redflag.fever.symptom',
        messageParams: {},
        relatedType: 'reaction',
        relatedId: id(400 + n),
        relatedParentId: undefined,
        stageCode: undefined,
        ruleId: 'redflag.fever',
        refinementStatus: undefined,
        dedupKey: `redflag.fever:2026-10-${10 + n}`,
        ...extra,
      });
    await repo.put(alert(1));
    await repo.put(flag(21));
    clock.advance(1_000);
    await repo.put(flag(20));
    await repo.put(flag(22, { status: 'read', readAt: T0 }));
    await repo.put(flag(23));
    await repo.softDelete(id(23));
    expect((await repo.listUnreadRedFlags()).map((a) => a.id)).toEqual([id(21), id(20)]);
  });
});
