// Spec 007 T34 service part (AC36, AC37): "Undo last restore" brings back the data from before the restore, saves the
// replaced data as a new pre_import backup (so the undo itself can be undone), and is unavailable once a
// pre_migration backup evicted the pre_import one.
import { afterEach, describe, expect, it } from 'vitest';
import golden from '../../test/fixtures/export/v1-006.json';
import { USER_TABLE_NAMES } from '../../domain/schemas/export-envelope';
import { buildFood, buildMeal, buildMealItem } from '../../test/factories';
import { FixedClock } from '../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';

let test: TestServices | undefined;
afterEach(async () => {
  await test?.dispose();
  test = undefined;
});

const fileOf = (content: unknown) => new File([JSON.stringify(content)], 'healthtracker-backup-2026-10-24.json');

async function tables(t: TestServices) {
  const env = await t.services.export.buildEnvelope();
  return Object.fromEntries(
    USER_TABLE_NAMES.map((name) => [name, [...env.tables[name]].sort((a, b) => a.id.localeCompare(b.id))]),
  );
}

/** A device with its own meal, restored from the golden file. */
async function restored() {
  const t = await createTestServices({ clock: new FixedClock('2026-10-26T15:00:00.000Z') });
  test = t;
  const food = buildFood({ id: '9a000000-0000-4000-8000-000000000001' });
  await t.db.foods.put(food);
  await t.db.meals.put(
    buildMeal({ id: '9a000000-0000-4000-8000-000000000002', items: [buildMealItem({ foodId: food.id })] }),
  );
  const before = await tables(t);
  const preview = await t.services.import.inspect(fileOf(golden), 'replace');
  if (preview.kind !== 'preview') throw new Error('expected a preview');
  t.clock.advance(60_000);
  await t.services.import.commit(preview, { userBackupFirst: false });
  await t.reconciler.run('import.completed');
  return { t, before, after: await tables(t) };
}

describe('undoLastRestore (T34)', () => {
  it('exposes the newest pre_import backup with its date and label', async () => {
    const { t } = await restored();
    expect(await t.services.import.latestPreImportBackup()).toMatchObject({
      createdAt: '2026-10-26T15:01:00.000Z',
      label: 'healthtracker-backup-2026-10-24.json',
    });
  });

  it('restores the data from before the restore, atomically, and it can itself be undone', async () => {
    const { t, before, after } = await restored();
    expect(after).not.toEqual(before);

    t.clock.advance(60_000);
    expect(await t.services.import.undoLastRestore()).toMatchObject({ kind: 'restored', mode: 'replace' });
    expect(await tables(t)).toEqual(before);
    const kept = await t.db.backups.toArray();
    expect(kept.map((b) => b.reason)).toEqual(['pre_import', 'pre_import']);

    t.clock.advance(60_000);
    expect((await t.services.import.undoLastRestore()).kind).toBe('restored');
    expect(await tables(t)).toEqual(after);
  });

  it('is hidden once two later pre_migration backups evicted the pre_import one (AC37)', async () => {
    const { t } = await restored();
    const { backups } = t.repos;
    t.clock.advance(60_000);
    await backups.write('pre_migration', { appVersion: '0' });
    expect(await t.services.import.latestPreImportBackup()).toBeDefined();
    t.clock.advance(60_000);
    await backups.write('pre_migration', { appVersion: '0' });
    expect(await t.services.import.latestPreImportBackup()).toBeUndefined();
    expect(await t.services.import.undoLastRestore()).toEqual({ kind: 'failed' });
  });

  it('without any backup, undo changes nothing', async () => {
    const t = await createTestServices();
    test = t;
    expect(await t.services.import.latestPreImportBackup()).toBeUndefined();
    expect(await t.services.import.undoLastRestore()).toEqual({ kind: 'failed' });
  });
});
