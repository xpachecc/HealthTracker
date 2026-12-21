// Spec 007 ImportService.commit — Combine and post-commit: AC28 end to end on the golden file, T33 (AC34: a second
// Combine is "Nothing new to add."), T25 (AC26/AC35: lastImportAt, import.completed after commit, reconcile — seeds,
// food usage, recent red flags — and routing incl. no profile → /setup/surgery), tolerance untouched on Replace
// (spec 004 T29 import part).
import { afterEach, describe, expect, it, vi } from 'vitest';
import golden from '../../test/fixtures/export/v1-006.json';
import minimal from '../../test/fixtures/export/v1-minimal.json';
import { SEED_FOODS } from '../../domain/reference/seed-foods';
import { ExportEnvelopeV1Schema } from '../../domain/schemas/export-envelope';
import { buildDailyHealth, buildMeal } from '../../test/factories';
import { FixedClock } from '../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import type { ImportPreview } from './import-service';

let test: TestServices | undefined;
afterEach(async () => {
  vi.restoreAllMocks();
  await test?.dispose();
  test = undefined;
});

const fileOf = (content: unknown) => new File([JSON.stringify(content)], 'healthtracker-backup-2026-10-24.json');

async function preview(t: TestServices, content: unknown, mode: 'replace' | 'merge'): Promise<ImportPreview> {
  const result = await t.services.import.inspect(fileOf(content), mode);
  if (result.kind !== 'preview') throw new Error(`expected a preview, got ${JSON.stringify(result)}`);
  return result;
}

async function settle(t: TestServices): Promise<void> {
  await t.reconciler.run('import.completed');
}

describe('ImportService.commit — Combine', () => {
  it('merges the file into local data in one transaction; a second Combine adds nothing (T33)', async () => {
    const t = await createTestServices({ clock: new FixedClock('2026-10-26T15:00:00.000Z') });
    test = t;
    const own = buildMeal({
      id: '8a000000-0000-4000-8000-000000000001',
      eatenAt: '2026-10-25T17:00:00.000Z',
      localDate: '2026-10-25',
    });
    const env = ExportEnvelopeV1Schema.parse(structuredClone(golden));
    await t.db.foods.bulkPut(env.tables.foods);
    await t.db.meals.put({
      ...own,
      items: own.items.map((i) => ({ ...i, foodId: env.tables.foods[0]?.id ?? i.foodId })),
      foodIds: [env.tables.foods[0]?.id ?? ''],
    });
    await t.db.dailyHealth.put(
      buildDailyHealth({
        id: '8a000000-0000-4000-8000-000000000002',
        localDate: '2026-10-23',
        updatedAt: '2026-10-01T00:00:00.000Z',
        pain: 1,
      }),
    );

    const events: string[] = [];
    t.events.on('import.completed', (event) => void events.push(event.mode));
    const first = await preview(t, golden, 'merge');
    expect(first.model.isNoop).toBe(false);
    expect(await t.services.import.commit(first, { userBackupFirst: false })).toMatchObject({
      kind: 'restored',
      mode: 'merge',
    });

    expect(await t.db.meals.count()).toBe(2);
    const day = (await t.db.dailyHealth.toArray()).filter((r) => r.localDate === '2026-10-23');
    expect(day).toHaveLength(1);
    expect(day[0]).toMatchObject({ id: '8a000000-0000-4000-8000-000000000002', bmCount: 2 }); // file row won, local id kept
    expect(await t.db.reactions.count()).toBe(4);
    expect((await t.db.backups.toArray()).map((b) => b.reason)).toEqual(['pre_import']);
    await vi.waitFor(() => expect(events).toEqual(['merge'])); // AC35
    expect(await t.repos.meta.get('lastImportAt')).toBe('2026-10-26T15:00:00.000Z');

    await settle(t);
    const second = await preview(t, golden, 'merge');
    expect(second.model.isNoop).toBe(true);
  });

  it('re-plans at commit time: a local change made after the preview is not overwritten by an older row (review SF-1)', async () => {
    const t = await createTestServices({ clock: new FixedClock('2026-10-26T15:00:00.000Z') });
    test = t;
    const localId = '8a000000-0000-4000-8000-000000000003';
    await t.db.dailyHealth.put(
      buildDailyHealth({ id: localId, localDate: '2026-10-23', updatedAt: '2026-10-01T00:00:00.000Z', pain: 1 }),
    );
    const p = await preview(t, golden, 'merge');
    expect(p.plan.writes.dailyHealth.some((row) => row.id === localId)).toBe(true); // the file's row wins at preview time

    // Meanwhile (e.g. the share sheet of "Save a backup first" is open) the check-in is edited on this phone.
    await t.db.dailyHealth.put(
      buildDailyHealth({ id: localId, localDate: '2026-10-23', updatedAt: '2026-10-26T14:59:00.000Z', pain: 7 }),
    );
    expect(await t.services.import.commit(p, { userBackupFirst: false })).toMatchObject({ kind: 'restored' });
    expect(await t.db.dailyHealth.get(localId)).toMatchObject({ pain: 7, updatedAt: '2026-10-26T14:59:00.000Z' });
    expect(await t.db.reactions.count()).toBe(4); // the rest of the file is still combined
  });

  it('a failure in the middle of the Combine transaction leaves the data unchanged', async () => {
    const t = await createTestServices({ clock: new FixedClock('2026-10-26T15:00:00.000Z') });
    test = t;
    const p = await preview(t, golden, 'merge');
    const before = await t.services.export.buildEnvelope();
    vi.spyOn(t.repos.reactions, 'bulkUpsert').mockRejectedValue(new Error('disk error'));
    expect(await t.services.import.commit(p, { userBackupFirst: false })).toEqual({ kind: 'failed' });
    expect((await t.services.export.buildEnvelope()).tables).toEqual(before.tables);
  });
});

describe('after commit (T25)', () => {
  it('sets lastImportAt, emits import.completed {mode} only after the commit, and lands on /today', async () => {
    const t = await createTestServices({ clock: new FixedClock('2026-10-26T15:00:00.000Z') });
    test = t;
    const seen: { mode: string; meals: number }[] = [];
    t.events.on('import.completed', (event) => {
      void t.db.meals.count().then((meals) => seen.push({ mode: event.mode, meals }));
    });
    const outcome = await t.services.import.commit(await preview(t, golden, 'replace'), { userBackupFirst: false });
    expect(outcome).toMatchObject({ kind: 'restored', route: '/today' });
    await vi.waitFor(() => expect(seen).toEqual([{ mode: 'replace', meals: 1 }]));
    expect(await t.repos.meta.get('lastImportAt')).toBe('2026-10-26T15:00:00.000Z');
    expect((await t.repos.profile.get())?.onboardingCompletedAt).toBe('2026-10-26T15:00:00.000Z');
  });

  it('a file without a profile lands on /setup/surgery (spec 002 AC2; decision 2026-11-09)', async () => {
    const t = await createTestServices();
    test = t;
    expect(
      await t.services.import.commit(await preview(t, minimal, 'replace'), { userBackupFirst: false }),
    ).toMatchObject({
      kind: 'restored',
      route: '/setup/surgery',
    });
  });

  it('reconcile ensures seeds and recomputes food usage', async () => {
    const t = await createTestServices({ clock: new FixedClock('2026-10-26T15:00:00.000Z') });
    test = t;
    const file = structuredClone(golden) as unknown as { tables: { foods: Record<string, unknown>[] } };
    file.tables.foods = file.tables.foods.map((food) => ({ ...food, useCount: 7 }));
    await t.services.import.commit(await preview(t, file, 'replace'), { userBackupFirst: false });
    await settle(t);
    const foods = await t.db.foods.toArray();
    expect(foods.filter((f) => f.seedKey !== undefined).length).toBeGreaterThanOrEqual(SEED_FOODS.length);
    const used = new Set((await t.db.meals.toArray()).flatMap((m) => m.foodIds));
    for (const food of foods) expect(food.useCount).toBe(used.has(food.id) ? 1 : 0);
  });

  it('reconcile evaluates red flags only within the recency window', async () => {
    // "Today" is 2026-10-23 in Chicago: the 10-23 fever check-in is recent; its alert is not in the file.
    const t = await createTestServices({ clock: new FixedClock('2026-10-23T18:00:00.000Z') });
    test = t;
    const file = structuredClone(golden) as unknown as {
      tables: { alerts: Record<string, unknown>[]; reactions: unknown[]; meals: unknown[] };
    };
    file.tables.alerts = [];
    file.tables.reactions = [];
    await t.services.import.commit(await preview(t, file, 'replace'), { userBackupFirst: false });
    await settle(t);
    const alerts = await t.db.alerts.toArray();
    expect(alerts.map((a) => a.dedupKey)).toEqual(['redflag.fever:2026-10-23']);
  });

  it('Replace never changes a food tolerance (spec 004 T29 import part)', async () => {
    const t = await createTestServices({ clock: new FixedClock('2026-10-26T15:00:00.000Z') });
    test = t;
    const file = structuredClone(golden) as unknown as { tables: { foods: Record<string, unknown>[] } };
    file.tables.foods = file.tables.foods.map((food, i) =>
      i === 0 ? { ...food, tolerance: 'avoid', toleranceUpdatedAt: '2026-10-21T00:00:00.000Z' } : food,
    );
    await t.services.import.commit(await preview(t, file, 'replace'), { userBackupFirst: false });
    await settle(t);
    const byId = new Map((await t.db.foods.toArray()).map((f) => [f.id, f]));
    for (const food of file.tables.foods) {
      expect(byId.get(food.id as string)).toMatchObject({ tolerance: food.tolerance ?? 'not_tried' });
    }
  });
});
