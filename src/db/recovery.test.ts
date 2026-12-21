import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { FixedClock } from '../test/utils/FixedClock';
import { openDatabase } from './open';
import { readRecoveryEnvelope } from './recovery';
import { buildMeal } from '../test/factories/meal';

const names: string[] = [];
let counter = 0;
afterEach(async () => {
  for (const name of names.splice(0)) await Dexie.delete(name);
});

describe('readRecoveryEnvelope', () => {
  it('returns every user table (incl. tombstones) without writing, and no infrastructure tables', async () => {
    const name = `test-recovery-${counter++}`;
    names.push(name);
    const clock = new FixedClock('2026-10-24T13:05:00.000Z', 'Europe/Berlin');
    const db = await openDatabase({ name, locale: 'de-DE', clock, ids: { uuid: () => crypto.randomUUID() }, appVersion: '1.2.3' });
    await db.meals.add(
      buildMeal({
        id: '3b241101-e2bb-4255-8caf-4136c566a962',
        createdAt: '2026-10-21T12:30:00.000Z',
        updatedAt: '2026-10-22T08:00:00.000Z',
        deletedAt: '2026-10-22T08:00:00.000Z',
        tz: 'Europe/Berlin',
        schemaVersion: 1,
      }),
    );
    await db.drafts.put({ key: 'form:x', formId: 'form:x', data: {}, updatedAt: '2026-10-22T08:00:00.000Z' });
    const changesBefore = await db.changes.count();
    db.close();

    const envelope = await readRecoveryEnvelope({ name, clock, appVersion: '1.2.3' });

    expect(envelope).toMatchObject({
      format: 'healthtracker-export',
      exportVersion: 1,
      appVersion: '1.2.3',
      dbVersion: 1,
      exportedAt: '2026-10-24T13:05:00.000Z',
      exportedTz: 'Europe/Berlin',
      includesDeleted: true,
    });
    expect(envelope.tables.settings).toHaveLength(1);
    expect(envelope.tables.meals).toHaveLength(1);
    for (const infra of ['drafts', 'changes', 'meta', 'secrets', 'backups']) expect(envelope.tables).not.toHaveProperty(infra);

    const reopened = await openDatabase({ name, locale: 'de-DE', clock, ids: { uuid: () => crypto.randomUUID() }, appVersion: '1.2.3' });
    expect(await reopened.changes.count()).toBe(changesBefore);
    reopened.close();
  });
});
