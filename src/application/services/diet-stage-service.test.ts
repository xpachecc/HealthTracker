import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DomainEvent } from '../events/domain-events';
import { createEventBus } from '../events/event-bus';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import type { UnitOfWork } from '../../repositories/types';
import { DietStageError, DietStageService } from './diet-stage-service';

// FixedClock default: 2026-10-24T13:05:00.000Z (Oct 24, 08:05 in America/Chicago).
const NOW = '2026-10-24T13:05:00.000Z';
let test: TestServices;
let events: DomainEvent[];

beforeEach(async () => {
  test = await createTestServices({ locale: 'en-US' });
  events = [];
  test.events.on('dietStage.changed', (event) => {
    events.push(event);
  });
});

afterEach(async () => {
  await test.dispose();
});

const service = () => test.services.dietStages;
const stageChanges = async () => (await test.db.changes.toArray()).filter((c) => c.entity === 'dietStageEntries');
const rows = () => test.db.dietStageEntries.toArray();

describe('DietStageService.setInitialStage (AC4)', () => {
  it('creates one open start entry and emits after commit', async () => {
    const entry = await service().setInitialStage('soft', '2026-10-18');
    expect(entry).toMatchObject({
      stageCode: 'soft',
      startedAt: '2026-10-18T05:00:00.000Z',
      direction: 'start',
      tz: 'America/Chicago',
    });
    expect(entry.endedAt).toBeUndefined();
    expect(await rows()).toEqual([entry]);
    expect(await stageChanges()).toHaveLength(1);
    expect(events).toEqual([{ type: 'dietStage.changed', entryId: entry.id, stageCode: 'soft' }]);
  });

  it('today → clock.now(); trims the note', async () => {
    const entry = await service().setInitialStage('pureed', '2026-10-24', '  clinic  ');
    expect(entry).toMatchObject({ startedAt: NOW, notes: 'clinic' });
  });

  it('refuses a second initial stage and a future date with no writes and no event', async () => {
    await service().setInitialStage('soft', '2026-10-18');
    events.length = 0;
    await expect(service().setInitialStage('pureed', '2026-10-20')).rejects.toMatchObject({
      error: { code: 'already_set' },
    });
    await expect(service().changeStage('pureed', '2026-10-25')).rejects.toBeInstanceOf(DietStageError);
    expect(await rows()).toHaveLength(1);
    expect(await stageChanges()).toHaveLength(1);
    expect(events).toEqual([]);
  });
});

describe('DietStageService.changeStage (AC8–AC13)', () => {
  it('today: 2 entity rows + 2 change rows in one transaction at the same instant', async () => {
    const first = await service().setInitialStage('soft', '2026-10-18');
    test.clock.advance(60_000);
    const later = new Date(test.clock.now()).toISOString();
    const { entry } = await service().changeStage('pureed', '2026-10-24', 'advised at clinic');

    const closed = await test.repos.dietStages.get(first.id);
    expect(closed?.endedAt).toBe(later);
    expect(entry).toMatchObject({
      stageCode: 'pureed',
      startedAt: later,
      direction: 'regress',
      notes: 'advised at clinic',
    });
    expect(entry.endedAt).toBeUndefined();
    const changes = (await stageChanges()).slice(1);
    expect(changes.map((c) => [c.entityId, c.op, c.at])).toEqual([
      [first.id, 'put', later],
      [entry.id, 'put', later],
    ]);
    expect(events.at(-1)).toEqual({ type: 'dietStage.changed', entryId: entry.id, stageCode: 'pureed' });
  });

  it('direction follows stage order (advance / regress)', async () => {
    await service().setInitialStage('pureed', '2026-10-10');
    expect((await service().changeStage('soft', '2026-10-12')).entry.direction).toBe('advance');
    expect((await service().changeStage('full_liquid', '2026-10-14')).entry.direction).toBe('regress');
    expect((await service().changeStage('regular', '2026-10-16')).entry.direction).toBe('advance');
  });

  it('backdated: starts at local midnight of the picked date (AC12)', async () => {
    await service().setInitialStage('soft', '2026-10-18');
    const { entry } = await service().changeStage('pureed', '2026-10-20');
    expect(entry.startedAt).toBe('2026-10-20T05:00:00.000Z');
  });

  it('a date before the current stage began is rejected with zero writes (AC13)', async () => {
    const open = await service().setInitialStage('soft', '2026-10-18');
    const before = { rows: await rows(), changes: await stageChanges() };
    events.length = 0;
    const attempt = service().changeStage('pureed', '2026-10-17');
    await expect(attempt).rejects.toBeInstanceOf(DietStageError);
    await expect(attempt).rejects.toMatchObject({
      error: { code: 'before_current', openEntryId: open.id, openStartedAt: '2026-10-18T05:00:00.000Z' },
    });
    expect(await rows()).toEqual(before.rows);
    expect(await stageChanges()).toEqual(before.changes);
    expect(events).toEqual([]);
  });

  it('the current stage is refused (AC8)', async () => {
    await service().setInitialStage('soft', '2026-10-18');
    await expect(service().changeStage('soft', '2026-10-24')).rejects.toMatchObject({ error: { code: 'same_stage' } });
  });

  it('with no history behaves as setInitialStage', async () => {
    const { entry } = await service().changeStage('soft', '2026-10-18');
    expect(entry).toMatchObject({ direction: 'start', stageCode: 'soft' });
  });

  it('undo soft-deletes the new entry and reopens the previous one in one transaction, then emits (AC11)', async () => {
    const first = await service().setInitialStage('soft', '2026-10-18');
    const { entry, undo } = await service().changeStage('pureed', '2026-10-24');
    const changesBefore = (await stageChanges()).length;
    test.clock.advance(5_000);
    await undo();

    expect(await test.repos.dietStages.listLive()).toEqual([
      expect.objectContaining({ id: first.id, stageCode: 'soft' }),
    ]);
    expect((await test.repos.dietStages.get(first.id))?.endedAt).toBeUndefined();
    expect((await test.repos.dietStages.get(entry.id, { includeDeleted: true }))?.deletedAt).toBeDefined();
    const undoChanges = (await stageChanges()).slice(changesBefore);
    expect(undoChanges.map((c) => [c.entityId, c.op])).toEqual([
      [first.id, 'put'],
      [entry.id, 'delete'],
    ]);
    expect(new Set(undoChanges.map((c) => c.at)).size).toBe(1);
    expect(events.at(-1)).toEqual({ type: 'dietStage.changed', entryId: first.id, stageCode: 'soft' });
  });

  it('undo of a first stage saved through the change route empties the history and emits dietStage.cleared (AC11, user decision 2026-10-25)', async () => {
    const all: DomainEvent[] = [];
    test.events.on('dietStage.cleared', (event) => {
      all.push(event);
    });
    const { undo } = await service().changeStage('soft', '2026-10-18');
    await undo();
    expect(await test.repos.dietStages.listLive()).toEqual([]);
    expect(all).toEqual([{ type: 'dietStage.cleared' }]);
  });

  it('never writes alerts (AC26)', async () => {
    await service().setInitialStage('soft', '2026-10-12');
    const { undo } = await service().changeStage('pureed', '2026-10-20');
    await undo();
    await service().changeStage('regular', '2026-10-24');
    expect(await test.db.alerts.count()).toBe(0);
    expect((await test.db.changes.toArray()).some((c) => c.entity === 'alerts')).toBe(false);
  });
});

describe('events and transactions (ADR-0010, AC28)', () => {
  it('emits only after the transaction committed', async () => {
    const order: string[] = [];
    const uow: UnitOfWork = {
      run: async (tables, fn) => {
        const result = await test.uow.run(tables, fn);
        order.push('commit');
        return result;
      },
    };
    const bus = createEventBus<DomainEvent>();
    bus.on('dietStage.changed', () => {
      order.push('event');
    });
    const svc = new DietStageService({
      dietStages: test.repos.dietStages,
      uow,
      events: bus,
      clock: test.clock,
      ids: test.ids,
    });
    await svc.setInitialStage('soft', '2026-10-18');
    expect(order).toEqual(['commit', 'event']);
  });

  it('a failed write aborts the whole change: no rows, no change rows, no event', async () => {
    await service().setInitialStage('soft', '2026-10-18');
    const before = { rows: await rows(), changes: await stageChanges() };
    events.length = 0;
    const repo = test.repos.dietStages;
    let puts = 0;
    const failing = Object.create(repo) as typeof repo;
    failing.put = async (input) => {
      puts += 1;
      if (puts === 2) throw new Error('disk error');
      return repo.put(input);
    };
    const bus = createEventBus<DomainEvent>();
    const seen: DomainEvent[] = [];
    bus.on('dietStage.changed', (e) => {
      seen.push(e);
    });
    const svc = new DietStageService({
      dietStages: failing,
      uow: test.uow,
      events: bus,
      clock: test.clock,
      ids: test.ids,
    });
    await expect(svc.changeStage('pureed', '2026-10-24')).rejects.toThrow('disk error');
    expect(await rows()).toEqual(before.rows);
    expect(await stageChanges()).toEqual(before.changes);
    expect(seen).toEqual([]);
  });

  it('dietStage.changed with no handler registered is a no-op (v1)', async () => {
    const bare = createEventBus<DomainEvent>();
    const svc = new DietStageService({
      dietStages: test.repos.dietStages,
      uow: test.uow,
      events: bare,
      clock: test.clock,
      ids: test.ids,
    });
    await expect(svc.setInitialStage('soft', '2026-10-18')).resolves.toMatchObject({ stageCode: 'soft' });
  });

  it('events carry the entry id and stage code only', async () => {
    await service().setInitialStage('soft', '2026-10-18', 'private note');
    expect(Object.keys(events[0] ?? {}).sort()).toEqual(['entryId', 'stageCode', 'type']);
  });
});
