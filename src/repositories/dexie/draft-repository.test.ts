import Dexie from 'dexie';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HealthDb } from '../../db/database';
import { FixedClock } from '../../test/utils/FixedClock';
import { DraftRepository } from './draft-repository';

let counter = 0;
let db: HealthDb;
let clock: FixedClock;
let drafts: DraftRepository;

beforeEach(async () => {
  db = new HealthDb(`test-drafts-${counter++}`);
  await db.open();
  clock = new FixedClock('2026-10-24T13:05:00.000Z');
  drafts = new DraftRepository(db, clock);
});

afterEach(async () => {
  db.close();
  await Dexie.delete(db.name);
});

describe('DraftRepository (AC35 storage)', () => {
  it('stores {key: formId, formId, data, updatedAt}', async () => {
    await drafts.put('form:meal-new', { food: 'x' });
    expect(await db.drafts.get('form:meal-new')).toEqual({
      key: 'form:meal-new',
      formId: 'form:meal-new',
      data: { food: 'x' },
      updatedAt: '2026-10-24T13:05:00.000Z',
    });
  });

  it('keeps one draft per form id, replacing it on each put', async () => {
    await drafts.put('form:meal-new', { step: 1 });
    clock.advance(500);
    await drafts.put('form:meal-new', { step: 2 });
    expect(await db.drafts.count()).toBe(1);
    expect(await drafts.get('form:meal-new')).toMatchObject({ data: { step: 2 }, updatedAt: '2026-10-24T13:05:00.500Z' });
  });

  it('deletes a draft', async () => {
    await drafts.put('form:meal-new', {});
    await drafts.delete('form:meal-new');
    expect(await drafts.get('form:meal-new')).toBeUndefined();
  });

  it('is not change-logged', async () => {
    await drafts.put('form:meal-new', {});
    await drafts.delete('form:meal-new');
    expect(await db.changes.count()).toBe(0);
  });
});
