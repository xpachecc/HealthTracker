import { describe, expect, it } from 'vitest';
import { applyHistoryWrites, checkHistoryInvariants, type HistoryWrite, type PlannedEntry } from './history-invariants';
import { planChange, planDelete, planEdit, planInitial, planUndo, type PlanResult, type StageRow } from './history-ops';

const TZ = 'America/Chicago';
const NOW = new Date('2026-10-24T13:05:00.000Z'); // Sat Oct 24, 08:05 CDT
const NEW_ID = '00000000-0000-4000-8000-0000000000aa';
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const day = (d: number) => `2026-10-${String(d).padStart(2, '0')}T05:00:00.000Z`; // local midnight

function row(n: number, fields: Omit<StageRow, 'id' | 'tz'> & { tz?: string }): StageRow {
  return { id: id(n), tz: TZ, ...fields };
}

// Clear [7, 9) → Full [9, 12) → Soft [12, 14) → Pureed [14, 18) → Soft [18, open).
const h1 = row(1, { stageCode: 'clear_liquid', startedAt: day(7), endedAt: day(9), direction: 'start' });
const h2 = row(2, { stageCode: 'full_liquid', startedAt: day(9), endedAt: day(12), direction: 'advance' });
const h3 = row(3, { stageCode: 'soft', startedAt: day(12), endedAt: day(14), direction: 'advance' });
const h4 = row(4, { stageCode: 'pureed', startedAt: day(14), endedAt: day(18), direction: 'regress' });
const h5 = row(5, { stageCode: 'soft', startedAt: day(18), direction: 'advance', notes: 'Dr. Rivera at follow-up' });
const history: StageRow[] = [h1, h2, h3, h4, h5];

/** Applies writes like the base repository, keeping tombstones (needed by planUndo). */
function applyRows(rows: readonly StageRow[], writes: readonly HistoryWrite[]): StageRow[] {
  const table = new Map(rows.map((r) => [r.id, { ...r }]));
  for (const w of writes) {
    if (w.op === 'put') {
      const deletedAt = table.get(w.entry.id)?.deletedAt;
      table.set(w.entry.id, deletedAt === undefined ? { ...w.entry } : { ...w.entry, deletedAt });
    } else {
      const current = table.get(w.id);
      if (current === undefined) throw new Error(`unknown ${w.id}`);
      const next: StageRow = { ...current };
      if (w.op === 'delete') next.deletedAt = NOW.toISOString();
      else delete next.deletedAt;
      table.set(w.id, next);
    }
  }
  return [...table.values()];
}

function ok(result: PlanResult) {
  if (!result.ok) throw new Error(`expected ok, got ${JSON.stringify(result.error)}`);
  return result.plan;
}

function after(rows: readonly StageRow[], result: PlanResult): PlannedEntry[] {
  return applyHistoryWrites(rows, ok(result).writes).sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
}

describe('planInitial (AC4)', () => {
  it('creates one open start entry; today → now', () => {
    const plan = ok(planInitial({ rows: [], code: 'soft', date: '2026-10-24', now: NOW, tz: TZ, newId: NEW_ID }));
    expect(plan.writes).toEqual([
      { op: 'put', entry: { id: NEW_ID, stageCode: 'soft', startedAt: NOW.toISOString(), direction: 'start', tz: TZ } },
    ]);
    expect(plan.open?.id).toBe(NEW_ID);
    expect(plan.captured).toEqual([{ id: NEW_ID, before: undefined }]);
  });

  it('a past date starts at local midnight; notes are trimmed, blank notes dropped', () => {
    const plan = ok(
      planInitial({
        rows: [],
        code: 'pureed',
        date: '2026-10-20',
        notes: '  clinic  ',
        now: NOW,
        tz: TZ,
        newId: NEW_ID,
      }),
    );
    expect(plan.writes[0]).toMatchObject({ op: 'put', entry: { startedAt: day(20), notes: 'clinic' } });
    const blank = ok(
      planInitial({ rows: [], code: 'pureed', date: '2026-10-20', notes: '   ', now: NOW, tz: TZ, newId: NEW_ID }),
    );
    expect(blank.writes[0]).not.toHaveProperty('entry.notes');
  });

  it('refuses when a live entry exists, or the date is in the future', () => {
    expect(planInitial({ rows: history, code: 'soft', date: '2026-10-24', now: NOW, tz: TZ, newId: NEW_ID })).toEqual({
      ok: false,
      error: { code: 'already_set' },
    });
    expect(planInitial({ rows: [], code: 'soft', date: '2026-10-25', now: NOW, tz: TZ, newId: NEW_ID })).toEqual({
      ok: false,
      error: { code: 'future' },
    });
  });

  it('is allowed when only tombstones exist', () => {
    const tombstone: StageRow = { ...h5, deletedAt: day(20) };
    expect(
      planInitial({ rows: [tombstone], code: 'soft', date: '2026-10-24', now: NOW, tz: TZ, newId: NEW_ID }).ok,
    ).toBe(true);
  });
});

describe('planChange (AC9–AC13)', () => {
  it('today: closes the open entry at now and opens the new one at the same instant', () => {
    const plan = ok(planChange({ rows: history, code: 'pureed', date: '2026-10-24', now: NOW, tz: TZ, newId: NEW_ID }));
    expect(plan.writes).toEqual([
      {
        op: 'put',
        entry: {
          id: id(5),
          stageCode: 'soft',
          startedAt: day(18),
          endedAt: NOW.toISOString(),
          direction: 'advance',
          notes: 'Dr. Rivera at follow-up',
          tz: TZ,
        },
      },
      {
        op: 'put',
        entry: { id: NEW_ID, stageCode: 'pureed', startedAt: NOW.toISOString(), direction: 'regress', tz: TZ },
      },
    ]);
    expect(plan.open).toMatchObject({ id: NEW_ID, stageCode: 'pureed' });
  });

  it('direction follows order: higher advance, lower regress', () => {
    const up = ok(planChange({ rows: history, code: 'regular', date: '2026-10-24', now: NOW, tz: TZ, newId: NEW_ID }));
    expect(up.open?.direction).toBe('advance');
    const down = ok(planChange({ rows: history, code: 'npo', date: '2026-10-24', now: NOW, tz: TZ, newId: NEW_ID }));
    expect(down.open?.direction).toBe('regress');
  });

  it('backdated: starts at local midnight of the picked date (AC12)', () => {
    const result = after(
      history,
      planChange({ rows: history, code: 'pureed', date: '2026-10-20', now: NOW, tz: TZ, newId: NEW_ID }),
    );
    expect(result.slice(-2).map((e) => [e.stageCode, e.startedAt, e.endedAt])).toEqual([
      ['soft', day(18), day(20)],
      ['pureed', day(20), undefined],
    ]);
  });

  it('a date whose instant is ≤ the open start is refused with the open entry id and start (AC13)', () => {
    for (const date of ['2026-10-18', '2026-10-15']) {
      expect(planChange({ rows: history, code: 'pureed', date, now: NOW, tz: TZ, newId: NEW_ID })).toEqual({
        ok: false,
        error: { code: 'before_current', openEntryId: id(5), openStartedAt: day(18) },
      });
    }
  });

  it('refuses the open stage and a future date', () => {
    expect(planChange({ rows: history, code: 'soft', date: '2026-10-24', now: NOW, tz: TZ, newId: NEW_ID })).toEqual({
      ok: false,
      error: { code: 'same_stage', openEntryId: id(5) },
    });
    expect(planChange({ rows: history, code: 'pureed', date: '2026-10-25', now: NOW, tz: TZ, newId: NEW_ID })).toEqual({
      ok: false,
      error: { code: 'future' },
    });
  });

  it('with no history behaves as planInitial', () => {
    const plan = ok(planChange({ rows: [], code: 'soft', date: '2026-10-24', now: NOW, tz: TZ, newId: NEW_ID }));
    expect(plan.open).toMatchObject({ direction: 'start', stageCode: 'soft' });
  });

  it('two changes on the same day are ordered by time', () => {
    const first = planChange({ rows: history, code: 'pureed', date: '2026-10-24', now: NOW, tz: TZ, newId: NEW_ID });
    const rows = after(history, first);
    const later = new Date(NOW.getTime() + 60_000);
    const second = planChange({ rows, code: 'regular', date: '2026-10-24', now: later, tz: TZ, newId: id(99) });
    expect(checkHistoryInvariants(after(rows, second), later)).toEqual([]);
    // At the same instant the second change is refused (start must be strictly later).
    expect(planChange({ rows, code: 'regular', date: '2026-10-24', now: NOW, tz: TZ, newId: id(99) })).toMatchObject({
      ok: false,
      error: { code: 'before_current' },
    });
  });

  it('undo soft-deletes the new entry and reopens the previous one (AC11)', () => {
    const plan = ok(planChange({ rows: history, code: 'pureed', date: '2026-10-24', now: NOW, tz: TZ, newId: NEW_ID }));
    const rows = applyRows(history, plan.writes);
    const undo = ok(planUndo({ rows, captured: plan.captured, now: NOW }));
    expect(undo.writes).toEqual([
      { op: 'put', entry: h5 },
      { op: 'delete', id: NEW_ID },
    ]);
    expect(undo.open?.id).toBe(id(5));
  });
});

describe('planEdit (AC19–AC20)', () => {
  it('middle entry: moves its start and the predecessor end in one plan', () => {
    const result = planEdit({ rows: history, id: id(3), date: '2026-10-11', now: NOW, tz: TZ });
    expect(ok(result).writes).toEqual([
      { op: 'put', entry: { ...h2, endedAt: day(11) } },
      { op: 'put', entry: { ...h3, startedAt: day(11) } },
    ]);
  });

  it('first entry: moves only its start (no predecessor); keeps direction start', () => {
    const rows = after(history, planEdit({ rows: history, id: id(1), date: '2026-10-05', now: NOW, tz: TZ }));
    expect(rows[0]).toMatchObject({ startedAt: day(5), endedAt: day(9), direction: 'start' });
  });

  it('open entry: can move to today (now) and keeps time when the date is unchanged', () => {
    const today = after(history, planEdit({ rows: history, id: id(5), date: '2026-10-24', now: NOW, tz: TZ }));
    expect(today.at(-1)?.startedAt).toBe(NOW.toISOString());
    expect(today.at(-2)?.endedAt).toBe(NOW.toISOString());
    const moved5 = { ...h5, startedAt: '2026-10-18T17:00:00.000Z' };
    const midday: StageRow[] = [h1, h2, h3, { ...h4, endedAt: '2026-10-18T17:00:00.000Z' }, moved5];
    expect(ok(planEdit({ rows: midday, id: id(5), date: '2026-10-18', notes: 'x', now: NOW, tz: TZ })).writes).toEqual([
      { op: 'put', entry: { ...moved5, notes: 'x' } },
    ]);
  });

  it('bounds error carries the predecessor stage/start and this entry end (AC20)', () => {
    expect(planEdit({ rows: history, id: id(3), date: '2026-10-09', now: NOW, tz: TZ })).toEqual({
      ok: false,
      error: {
        code: 'out_of_bounds',
        entryId: id(3),
        isOpen: false,
        predecessor: { id: id(2), stageCode: 'full_liquid', startedAt: day(9) },
        endedAt: day(14),
      },
    });
    expect(planEdit({ rows: history, id: id(3), date: '2026-10-14', now: NOW, tz: TZ })).toMatchObject({
      ok: false,
      error: { code: 'out_of_bounds' },
    });
  });

  it('open entry: a future date is out of bounds with isOpen and no endedAt', () => {
    expect(planEdit({ rows: history, id: id(5), date: '2026-10-25', now: NOW, tz: TZ })).toEqual({
      ok: false,
      error: {
        code: 'out_of_bounds',
        entryId: id(5),
        isOpen: true,
        predecessor: { id: id(4), stageCode: 'pureed', startedAt: day(14) },
      },
    });
  });

  it('notes: null or blank removes, text is trimmed; omitted leaves it', () => {
    expect(
      after(history, planEdit({ rows: history, id: id(5), notes: null, now: NOW, tz: TZ })).at(-1),
    ).not.toHaveProperty('notes');
    expect(
      after(history, planEdit({ rows: history, id: id(5), notes: '  ', now: NOW, tz: TZ })).at(-1),
    ).not.toHaveProperty('notes');
    expect(after(history, planEdit({ rows: history, id: id(4), notes: ' new ', now: NOW, tz: TZ }))[3]?.notes).toBe(
      'new',
    );
    expect(ok(planEdit({ rows: history, id: id(4), now: NOW, tz: TZ })).writes).toEqual([]);
  });

  it('a moved start takes the current zone', () => {
    const rows = after(
      history,
      planEdit({ rows: history, id: id(4), date: '2026-10-15', now: NOW, tz: 'Europe/Berlin' }),
    );
    expect(rows[3]).toMatchObject({ tz: 'Europe/Berlin', startedAt: '2026-10-14T22:00:00.000Z' });
  });

  it('unknown or deleted id → not_found', () => {
    expect(planEdit({ rows: history, id: NEW_ID, now: NOW, tz: TZ })).toEqual({
      ok: false,
      error: { code: 'not_found', entryId: NEW_ID },
    });
  });
});

describe('planDelete (AC21–AC22)', () => {
  it('open entry: predecessor becomes current', () => {
    const rows = after(history, planDelete({ rows: history, id: id(5), now: NOW }));
    expect(rows.at(-1)).toMatchObject({ id: id(4), stageCode: 'pureed' });
    expect(rows.at(-1)).not.toHaveProperty('endedAt');
  });

  it('middle entry: predecessor extends to its end; successor direction recomputed', () => {
    const plan = ok(planDelete({ rows: history, id: id(4), now: NOW }));
    expect(plan.writes).toEqual([
      { op: 'delete', id: id(4) },
      { op: 'put', entry: { ...h3, endedAt: day(18) } },
      { op: 'put', entry: { ...h5, direction: 'change' } }, // Soft → Soft
    ]);
  });

  it('first entry: successor direction becomes start', () => {
    const rows = after(history, planDelete({ rows: history, id: id(1), now: NOW }));
    expect(rows[0]).toMatchObject({ id: id(2), direction: 'start' });
  });

  it('the sole live entry is refused', () => {
    const sole: StageRow[] = [h5, { ...h4, deletedAt: day(20) }];
    expect(planDelete({ rows: sole, id: id(5), now: NOW })).toEqual({
      ok: false,
      error: { code: 'sole_entry', entryId: id(5) },
    });
  });

  it('undo restores the prior state exactly', () => {
    for (const target of [1, 3, 4, 5]) {
      const plan = ok(planDelete({ rows: history, id: id(target), now: NOW }));
      const rows = applyRows(history, plan.writes);
      const undo = ok(planUndo({ rows, captured: plan.captured, now: NOW }));
      const restored = applyHistoryWrites(rows, undo.writes).sort(
        (a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt),
      );
      expect(restored).toEqual(history);
      expect(undo.writes).toContainEqual({ op: 'restore', id: id(target) });
    }
  });
});

describe('planUndo', () => {
  it('a stale undo that would break the invariants is refused', () => {
    // Undo a change after another change happened: reopening the old entry would leave two open entries.
    const first = ok(
      planChange({ rows: history, code: 'pureed', date: '2026-10-20', now: NOW, tz: TZ, newId: NEW_ID }),
    );
    const rows1 = applyRows(history, first.writes);
    const second = ok(
      planChange({ rows: rows1, code: 'regular', date: '2026-10-24', now: NOW, tz: TZ, newId: id(99) }),
    );
    const rows2 = applyRows(rows1, second.writes);
    expect(planUndo({ rows: rows2, captured: first.captured, now: NOW })).toMatchObject({
      ok: false,
      error: { code: 'invariant' },
    });
  });
});
