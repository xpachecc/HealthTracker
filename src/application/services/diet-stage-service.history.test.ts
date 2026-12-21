import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkHistoryInvariants } from '../../domain/diet/history-invariants';
import type { DomainEvent } from '../events/domain-events';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import { DietStageError } from './diet-stage-service';

// FixedClock default: 2026-10-24T13:05:00.000Z (Oct 24, 08:05 in America/Chicago); local midnight = 05:00Z.
const day = (d: number) => `2026-10-${String(d).padStart(2, '0')}T05:00:00.000Z`;
let test: TestServices;
let events: DomainEvent[];
let ids: { clear: string; full: string; soft: string; pureed: string };

beforeEach(async () => {
  test = await createTestServices({ locale: 'en-US' });
  const s = test.services.dietStages;
  // Clear [7, 9) → Full [9, 12) → Soft [12, 18) → Pureed [18, open).
  const clear = await s.setInitialStage('clear_liquid', '2026-10-07');
  const full = (await s.changeStage('full_liquid', '2026-10-09')).entry;
  const soft = (await s.changeStage('soft', '2026-10-12', 'from clinic')).entry;
  const pureed = (await s.changeStage('pureed', '2026-10-18')).entry;
  ids = { clear: clear.id, full: full.id, soft: soft.id, pureed: pureed.id };
  events = [];
  test.events.on('dietStage.changed', (event) => {
    events.push(event);
  });
});

afterEach(async () => {
  await test.dispose();
});

const service = () => test.services.dietStages;
const live = () => test.repos.dietStages.listLive();
const allRows = () => test.db.dietStageEntries.toArray();
const changeRows = async () => (await test.db.changes.toArray()).filter((c) => c.entity === 'dietStageEntries');
const snapshot = async () => ({ rows: await allRows(), changes: await changeRows() });
const expectValid = async () => expect(checkHistoryInvariants(await allRows(), test.clock.now())).toEqual([]);

describe('DietStageService.editEntry (AC19–AC20)', () => {
  it('moves the start and the predecessor endedAt in one transaction', async () => {
    const before = (await changeRows()).length;
    await service().editEntry(ids.soft, { date: '2026-10-11' });
    const rows = await live();
    expect(rows.map((e) => [e.stageCode, e.startedAt, e.endedAt])).toEqual([
      ['clear_liquid', day(7), day(9)],
      ['full_liquid', day(9), day(11)],
      ['soft', day(11), day(18)],
      ['pureed', day(18), undefined],
    ]);
    const added = (await changeRows()).slice(before);
    expect(added.map((c) => [c.entityId, c.op])).toEqual([
      [ids.full, 'put'],
      [ids.soft, 'put'],
    ]);
    expect(new Set(added.map((c) => c.at)).size).toBe(1);
    expect(events).toEqual([{ type: 'dietStage.changed', entryId: ids.pureed, stageCode: 'pureed' }]);
    await expectValid();
  });

  it('edits and removes the note without touching dates', async () => {
    await service().editEntry(ids.full, { notes: '  noted  ' });
    expect((await test.repos.dietStages.get(ids.full))?.notes).toBe('noted');
    await service().editEntry(ids.soft, { notes: null });
    expect((await test.repos.dietStages.get(ids.soft))?.notes).toBeUndefined();
    expect((await live()).map((e) => e.startedAt)).toEqual([day(7), day(9), day(12), day(18)]);
  });

  it('bounds violations write nothing and carry the predecessor context', async () => {
    const before = await snapshot();
    const tooEarly = service().editEntry(ids.soft, { date: '2026-10-09' });
    await expect(tooEarly).rejects.toBeInstanceOf(DietStageError);
    await expect(tooEarly).rejects.toMatchObject({
      error: {
        code: 'out_of_bounds',
        predecessor: { stageCode: 'full_liquid', startedAt: day(9) },
        endedAt: day(18),
        isOpen: false,
      },
    });
    await expect(service().editEntry(ids.soft, { date: '2026-10-18' })).rejects.toMatchObject({
      error: { code: 'out_of_bounds' },
    });
    await expect(service().editEntry(ids.pureed, { date: '2026-10-25' })).rejects.toMatchObject({
      error: { code: 'out_of_bounds', isOpen: true },
    });
    expect(await snapshot()).toEqual(before);
    expect(events).toEqual([]);
  });
});

describe('DietStageService.deleteEntry (AC21–AC22)', () => {
  it.each([
    ['open', 'pureed', ['clear_liquid', 'full_liquid', 'soft']],
    ['middle', 'full', ['clear_liquid', 'soft', 'pureed']],
    ['first', 'clear', ['full_liquid', 'soft', 'pureed']],
  ] as const)(
    '%s entry: deletes, keeps the history contiguous, and Undo restores it exactly',
    async (label, key, remaining) => {
      const before = await live();
      const { undo } = await service().deleteEntry(ids[key]);
      const after = await live();
      expect(after.map((e) => e.stageCode)).toEqual(remaining);
      await expectValid();
      if (label === 'first') expect(after[0]?.direction).toBe('start');
      if (label === 'open') expect(after.at(-1)?.endedAt).toBeUndefined();
      if (label === 'middle') expect(after[0]?.endedAt).toBe(day(12));
      expect((await test.repos.dietStages.get(ids[key], { includeDeleted: true }))?.deletedAt).toBeDefined();

      test.clock.advance(5_000);
      await undo();
      const restored = await live();
      const stageFields = (rows: typeof before) =>
        rows.map(({ id, stageCode, startedAt, endedAt, direction, notes, tz }) => ({
          id,
          stageCode,
          startedAt,
          endedAt,
          direction,
          notes,
          tz,
        }));
      expect(stageFields(restored)).toEqual(stageFields(before));
      expect((await changeRows()).some((c) => c.entityId === ids[key] && c.op === 'restore')).toBe(true);
      await expectValid();
      expect(events.at(-1)).toEqual({ type: 'dietStage.changed', entryId: ids.pureed, stageCode: 'pureed' });
    },
  );

  it('refuses to delete the only live entry, writing nothing (AC22)', async () => {
    await service().deleteEntry(ids.pureed);
    await service().deleteEntry(ids.soft);
    await service().deleteEntry(ids.full);
    const before = await snapshot();
    await expect(service().deleteEntry(ids.clear)).rejects.toMatchObject({
      error: { code: 'sole_entry', entryId: ids.clear },
    });
    expect(await snapshot()).toEqual(before);
  });

  it('unknown id → not_found, nothing written', async () => {
    const before = await snapshot();
    await expect(service().deleteEntry('00000000-0000-4000-8000-000000000999')).rejects.toMatchObject({
      error: { code: 'not_found' },
    });
    expect(await snapshot()).toEqual(before);
  });
});

describe('invariants after every mutation (AC23)', () => {
  it('hold across a mixed sequence of set/change/undo/edit/delete', async () => {
    await expectValid();
    const { undo } = await service().changeStage('soft', '2026-10-20');
    await expectValid();
    await undo();
    await expectValid();
    await service().editEntry(ids.pureed, { date: '2026-10-19' });
    await expectValid();
    const del = await service().deleteEntry(ids.soft);
    await expectValid();
    await del.undo();
    await expectValid();
    await service().changeStage('regular', '2026-10-24');
    await expectValid();
    expect(await test.db.alerts.count()).toBe(0);
  });
});
