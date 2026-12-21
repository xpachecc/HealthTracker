// Spec 003 AC29: `import.completed` triggers reconcile, whose `diet.repairHistory` job repairs a merged stage history.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkHistoryInvariants } from '../domain/diet/history-invariants';
import type { DietStageEntry } from '../domain/schemas/diet-stage-entry';
import { buildDietStageEntry } from '../test/factories';
import { createTestServices, type TestServices } from '../test/utils/createTestServices';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const day = (d: number) => `2026-10-${String(d).padStart(2, '0')}T05:00:00.000Z`;
let test: TestServices;

beforeEach(async () => {
  test = await createTestServices({ locale: 'en-US' });
});

afterEach(async () => {
  await test.dispose();
});

const row = (n: number, overrides: Partial<DietStageEntry>) => buildDietStageEntry({ id: id(n), ...overrides });

/** Simulates a merge import: rows written as given (import path), then the event spec 007 emits after commit. */
async function importAndReconcile(rows: DietStageEntry[]): Promise<void> {
  await test.repos.dietStages.bulkUpsert(rows, { preserveTimestamps: true });
  test.events.emit({ type: 'import.completed', mode: 'merge' });
  // Same debounced run the event handler started; resolves when the job queue has finished.
  await test.reconciler.run('import.completed');
}

describe('reconcile diet.repairHistory on import.completed (AC29)', () => {
  it('repairs two open entries and a duplicate start, writing change rows and keeping codes/notes', async () => {
    const rows = [
      row(1, { stageCode: 'clear_liquid', startedAt: day(7), direction: 'start', notes: 'a' }),
      row(2, { stageCode: 'soft', startedAt: day(12), direction: 'advance', updatedAt: '2026-10-12T15:00:00.000Z' }),
      row(3, {
        stageCode: 'pureed',
        startedAt: day(12),
        direction: 'start',
        notes: 'b',
        updatedAt: '2026-10-13T15:00:00.000Z',
      }),
    ];
    await importAndReconcile(rows);
    const all = await test.db.dietStageEntries.toArray();
    expect(checkHistoryInvariants(all, test.clock.now())).toEqual([]);
    const live = await test.repos.dietStages.listLive();
    expect(live.map((e) => [e.id, e.stageCode, e.startedAt, e.endedAt, e.direction, e.notes])).toEqual([
      [id(1), 'clear_liquid', day(7), day(12), 'start', 'a'],
      [id(3), 'pureed', day(12), undefined, 'advance', 'b'],
    ]);
    expect(all.find((e) => e.id === id(2))?.deletedAt).toBeDefined();
    const repairChanges = (await test.db.changes.toArray()).filter((c) => c.entity === 'dietStageEntries').slice(3);
    expect(repairChanges.map((c) => [c.entityId, c.op])).toEqual([
      [id(2), 'delete'],
      [id(1), 'put'],
      [id(3), 'put'],
    ]);
  });

  it('a valid history is left untouched (no writes)', async () => {
    await importAndReconcile([
      row(1, { stageCode: 'clear_liquid', startedAt: day(7), endedAt: day(9), direction: 'start' }),
      row(2, { stageCode: 'full_liquid', startedAt: day(9), direction: 'advance' }),
    ]);
    expect((await test.db.changes.toArray()).filter((c) => c.entity === 'dietStageEntries')).toHaveLength(2);
  });

  it('repairAfterImport returns the number of rows changed', async () => {
    await test.repos.dietStages.bulkUpsert(
      [
        row(1, { stageCode: 'soft', startedAt: day(12), direction: 'start' }),
        row(2, { stageCode: 'pureed', startedAt: day(14), direction: 'start' }),
      ],
      { preserveTimestamps: true },
    );
    expect(await test.services.dietStages.repairAfterImport()).toBe(2);
    expect(await test.services.dietStages.repairAfterImport()).toBe(0);
  });

  it('app.started also runs the repair, so a history left broken is fixed on the next launch (user decision 2026-10-25)', async () => {
    await test.repos.dietStages.bulkUpsert(
      [
        row(1, { stageCode: 'soft', startedAt: day(12), direction: 'start' }),
        row(2, { stageCode: 'pureed', startedAt: day(14), direction: 'start' }),
      ],
      { preserveTimestamps: true },
    );
    await test.reconciler.run('app.started');
    expect(checkHistoryInvariants(await test.db.dietStageEntries.toArray(), test.clock.now())).toEqual([]);
    // Idempotent: a second launch with a valid history writes nothing.
    const changes = await test.db.changes.count();
    await test.reconciler.run('app.started');
    expect(await test.db.changes.count()).toBe(changes);
  });

  it('other reconcile triggers do not run the repair', async () => {
    await test.repos.dietStages.bulkUpsert(
      [
        row(1, { stageCode: 'soft', startedAt: day(12), direction: 'start' }),
        row(2, { stageCode: 'pureed', startedAt: day(14), direction: 'start' }),
      ],
      { preserveTimestamps: true },
    );
    await test.reconciler.run('day.rolledOver');
    await test.reconciler.run('network.online');
    expect((await test.repos.dietStages.listLive()).filter((e) => e.endedAt === undefined)).toHaveLength(2);
  });
});
