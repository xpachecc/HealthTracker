// Spec 006 B5 check-in red-flag rules: T22 (unit), T23, T24 (incl. DST week), T25, T26, T28.
import { describe, expect, it } from 'vitest';
import { buildDailyHealth } from '../../test/factories/daily-health';
import type { DailyHealthInput } from '../schemas/daily-health';
import {
  datesToReevaluate,
  evaluateCheckInRedFlags,
  isRecentCheckInDate,
  localDateOfRedFlagKey,
  type CheckInRedFlagModules,
  type CheckInRedFlagRow,
} from './red-flag-rules';

const TODAY = '2026-10-24';
const BOWEL: CheckInRedFlagModules = { bowel: true, ostomy: false };
const OSTOMY: CheckInRedFlagModules = { bowel: false, ostomy: true };
const BOTH: CheckInRedFlagModules = { bowel: true, ostomy: true };

let seq = 0;
/** A live check-in row for `localDate` with only the given measures (plus `notes` when none, to stay valid). */
function row(localDate: string, input: Partial<DailyHealthInput> = {}): CheckInRedFlagRow {
  seq += 1;
  const measures = Object.keys(input).length === 0 ? { notes: 'x' } : {};
  return buildDailyHealth({
    id: `40000000-0000-4000-8000-${String(seq).padStart(12, '0')}`,
    localDate,
    overall: undefined,
    energy: undefined,
    pain: undefined,
    mood: undefined,
    appetite: undefined,
    ...measures,
    ...input,
  });
}
const noBmNoGas = (localDate: string, extra: Partial<DailyHealthInput> = {}) =>
  row(localDate, { bmCount: 0, gasPassed: false, ...extra });
const noOutputNoGas = (localDate: string, extra: Partial<DailyHealthInput> = {}) =>
  row(localDate, { ostomyOutput: { emptyings: 0 }, gasPassed: false, ...extra });

function evaluate(rows: CheckInRedFlagRow[], date = TODAY, modules = BOWEL, today = TODAY) {
  return evaluateCheckInRedFlags({ rows, date, today, modules });
}
const keys = (rows: CheckInRedFlagRow[], date = TODAY, modules = BOWEL, today = TODAY) =>
  evaluate(rows, date, modules, today).map((h) => h.dedupKey);

describe('T22 — redflag.fever from temperature (AC22)', () => {
  it('38.3 °C → hit with the alert fields and params as entered', () => {
    const r = row(TODAY, { temperature: { value: 38.3, unit: 'c' } });
    expect(evaluate([r])).toEqual([
      {
        ruleId: 'redflag.fever',
        messageKey: 'redflag.fever.temperature',
        params: { value: '38.3', unit: 'c' },
        relatedType: 'daily_health',
        relatedId: r.id,
        localDate: TODAY,
        dedupKey: 'redflag.fever:2026-10-24',
      },
    ]);
  });

  it('threshold 37.9 / 38.0 °C and 100.3 / 100.4 °F; 101.0 °F keeps its unit', () => {
    const fires = (value: number, unit: 'c' | 'f') => evaluate([row(TODAY, { temperature: { value, unit } })]).length;
    expect(fires(37.9, 'c')).toBe(0);
    expect(fires(38.0, 'c')).toBe(1);
    expect(fires(100.3, 'f')).toBe(0);
    expect(fires(100.4, 'f')).toBe(1);
    expect(evaluate([row(TODAY, { temperature: { value: 101, unit: 'f' } })])[0]?.params).toEqual({
      value: '101.0',
      unit: 'f',
    });
  });

  it('no temperature → no fever hit', () => {
    expect(evaluate([row(TODAY, { pain: 3 })])).toEqual([]);
  });
});

describe('T23 — redflag.severe_pain from check-in pain (AC23)', () => {
  it('pain 8 fires with the check-in message key; 7 does not', () => {
    const r = row(TODAY, { pain: 8 });
    expect(evaluate([r])).toEqual([
      {
        ruleId: 'redflag.severe_pain',
        messageKey: 'redflag.severe_pain.checkin',
        params: { severity: '8' },
        relatedType: 'daily_health',
        relatedId: r.id,
        localDate: TODAY,
        dedupKey: 'redflag.severe_pain:2026-10-24',
      },
    ]);
    expect(evaluate([row(TODAY, { pain: 7 })])).toEqual([]);
    expect(evaluate([row(TODAY, { pain: 10 })])[0]?.params).toEqual({ severity: '10' });
  });

  it('several hits come back in notice order (severe pain, fever, no BM/gas)', () => {
    const rows = [
      noBmNoGas('2026-10-22'),
      noBmNoGas('2026-10-23'),
      noBmNoGas(TODAY, { pain: 9, temperature: { value: 38.5, unit: 'c' } }),
    ];
    expect(evaluate(rows).map((h) => h.ruleId)).toEqual(['redflag.severe_pain', 'redflag.fever', 'redflag.no_bm_gas']);
  });
});

describe('T24 — redflag.no_bm_gas, bowel module, N = 3 (AC24)', () => {
  it('3 consecutive days with bmCount 0 and gasPassed false fire, keyed on the first date', () => {
    const rows = [noBmNoGas('2026-10-22'), noBmNoGas('2026-10-23'), noBmNoGas(TODAY)];
    const hits = evaluate(rows);
    expect(hits).toEqual([
      {
        ruleId: 'redflag.no_bm_gas',
        messageKey: 'redflag.no_bm_gas',
        params: { days: '3' },
        relatedType: 'daily_health',
        relatedId: rows[2]?.id,
        localDate: TODAY,
        dedupKey: 'redflag.no_bm_gas:2026-10-22',
      },
    ]);
    expect(localDateOfRedFlagKey(hits[0]?.dedupKey ?? '')).toBe('2026-10-22');
  });

  it('two days are not enough', () => {
    expect(evaluate([noBmNoGas('2026-10-23'), noBmNoGas(TODAY)])).toEqual([]);
  });

  it('a missing day (gap) breaks the run — absence is never evidence', () => {
    expect(evaluate([noBmNoGas('2026-10-21'), noBmNoGas('2026-10-23'), noBmNoGas(TODAY)])).toEqual([]);
  });

  it('a deleted row is a missing day', () => {
    const deleted = { ...noBmNoGas('2026-10-23'), deletedAt: '2026-10-24T01:00:00.000Z' };
    expect(evaluate([noBmNoGas('2026-10-22'), deleted, noBmNoGas(TODAY)])).toEqual([]);
  });

  it('bmCount absent or > 0 on any day does not fire', () => {
    expect(evaluate([noBmNoGas('2026-10-22'), row('2026-10-23', { gasPassed: false }), noBmNoGas(TODAY)])).toEqual([]);
    expect(evaluate([noBmNoGas('2026-10-22'), noBmNoGas('2026-10-23', { bmCount: 1 }), noBmNoGas(TODAY)])).toEqual([]);
  });

  it('gasPassed true or absent on any day does not fire', () => {
    expect(evaluate([noBmNoGas('2026-10-22', { gasPassed: true }), noBmNoGas('2026-10-23'), noBmNoGas(TODAY)])).toEqual(
      [],
    );
    expect(evaluate([noBmNoGas('2026-10-22'), row('2026-10-23', { bmCount: 0 }), noBmNoGas(TODAY)])).toEqual([]);
  });

  it('D itself must qualify (an earlier run does not fire for a later normal day)', () => {
    const rows = [
      noBmNoGas('2026-10-21'),
      noBmNoGas('2026-10-22'),
      noBmNoGas('2026-10-23'),
      row(TODAY, { bmCount: 1 }),
    ];
    expect(evaluate(rows)).toEqual([]);
  });

  it('bowel rule does not run when only the ostomy module is on', () => {
    expect(evaluate([noBmNoGas('2026-10-22'), noBmNoGas('2026-10-23'), noBmNoGas(TODAY)], TODAY, OSTOMY)).toEqual([]);
  });

  it('DST week (US fall back on 2026-11-01): the run is counted by localDate only', () => {
    const today = '2026-11-02';
    const rows = [noBmNoGas('2026-10-31'), noBmNoGas('2026-11-01'), noBmNoGas(today)];
    expect(keys(rows, today, BOWEL, today)).toEqual(['redflag.no_bm_gas:2026-10-31']);
    // Spring forward (2027-03-14) as well.
    const spring = '2027-03-15';
    expect(keys([noBmNoGas('2027-03-13'), noBmNoGas('2027-03-14'), noBmNoGas(spring)], spring, BOWEL, spring)).toEqual([
      'redflag.no_bm_gas:2027-03-13',
    ]);
  });
});

describe('T25 — run-start dedup (AC25)', () => {
  it('a run of 4 keeps the same dedupKey as the run of 3 (no second alert)', () => {
    const rows = [noBmNoGas('2026-10-21'), noBmNoGas('2026-10-22'), noBmNoGas('2026-10-23')];
    expect(keys(rows, '2026-10-23')).toEqual(['redflag.no_bm_gas:2026-10-21']);
    const four = [...rows, noBmNoGas(TODAY)];
    expect(keys(four)).toEqual(['redflag.no_bm_gas:2026-10-21']);
    expect(evaluate(four)[0]?.params).toEqual({ days: '4' });
  });

  it('a broken run followed by a new run of 3 gets a new key', () => {
    const today = '2026-10-28';
    const rows = [
      noBmNoGas('2026-10-20'),
      noBmNoGas('2026-10-21'),
      noBmNoGas('2026-10-22'),
      row('2026-10-23', { bmCount: 2, gasPassed: true }),
      noBmNoGas('2026-10-26'),
      noBmNoGas('2026-10-27'),
      noBmNoGas(today),
    ];
    expect(keys(rows, today, BOWEL, today)).toEqual(['redflag.no_bm_gas:2026-10-26']);
  });
});

describe('T26 — ostomy module, N = 1 (AC26)', () => {
  it('emptyings 0 and gasPassed false on D fires with the ostomy message key, days 1', () => {
    const r = noOutputNoGas(TODAY);
    expect(evaluate([r], TODAY, OSTOMY)).toEqual([
      {
        ruleId: 'redflag.no_bm_gas',
        messageKey: 'redflag.no_output_gas',
        params: { days: '1' },
        relatedType: 'daily_health',
        relatedId: r.id,
        localDate: TODAY,
        dedupKey: 'redflag.no_bm_gas:2026-10-24',
      },
    ]);
  });

  it('absent emptyings, emptyings > 0, gas true or absent do not fire', () => {
    expect(
      evaluate([row(TODAY, { ostomyOutput: { consistency: 'liquid' }, gasPassed: false })], TODAY, OSTOMY),
    ).toEqual([]);
    expect(evaluate([noOutputNoGas(TODAY, { ostomyOutput: { emptyings: 1 } })], TODAY, OSTOMY)).toEqual([]);
    expect(evaluate([noOutputNoGas(TODAY, { gasPassed: true })], TODAY, OSTOMY)).toEqual([]);
    expect(evaluate([row(TODAY, { ostomyOutput: { emptyings: 0 } })], TODAY, OSTOMY)).toEqual([]);
  });

  it('consecutive ostomy days share the run-start key', () => {
    expect(keys([noOutputNoGas('2026-10-23'), noOutputNoGas(TODAY)], TODAY, OSTOMY)).toEqual([
      'redflag.no_bm_gas:2026-10-23',
    ]);
  });

  it('ostomy rule does not run when only the bowel module is on', () => {
    expect(evaluate([noOutputNoGas(TODAY)], TODAY, BOWEL)).toEqual([]);
  });

  it('both modules on: either condition can fire; one hit per dedupKey', () => {
    expect(evaluate([noOutputNoGas(TODAY)], TODAY, BOTH).map((h) => h.messageKey)).toEqual(['redflag.no_output_gas']);
    const bowelRun = [noBmNoGas('2026-10-22'), noBmNoGas('2026-10-23'), noBmNoGas(TODAY)];
    expect(evaluate(bowelRun, TODAY, BOTH).map((h) => h.messageKey)).toEqual(['redflag.no_bm_gas']);
    // Both qualify on all three days → same run start → a single hit (bowel first).
    const both = ['2026-10-22', '2026-10-23', TODAY].map((d) => noBmNoGas(d, { ostomyOutput: { emptyings: 0 } }));
    expect(evaluate(both, TODAY, BOTH).map((h) => `${h.messageKey}@${h.dedupKey}`)).toEqual([
      'redflag.no_bm_gas@redflag.no_bm_gas:2026-10-22',
    ]);
  });
});

describe('T28 — recency guard today − 2 (AC28)', () => {
  it('isRecentCheckInDate boundary', () => {
    expect(isRecentCheckInDate('2026-10-24', TODAY)).toBe(true);
    expect(isRecentCheckInDate('2026-10-22', TODAY)).toBe(true);
    expect(isRecentCheckInDate('2026-10-21', TODAY)).toBe(false);
  });

  it('yesterday and today − 2 are evaluated; today − 3 is not', () => {
    expect(evaluate([row('2026-10-23', { pain: 9 })], '2026-10-23')).toHaveLength(1);
    expect(evaluate([row('2026-10-22', { temperature: { value: 39, unit: 'c' } })], '2026-10-22')).toHaveLength(1);
    expect(evaluate([row('2026-10-21', { pain: 9 })], '2026-10-21')).toEqual([]);
  });

  it('a run ending at today − 3 is not evaluated', () => {
    const rows = [noBmNoGas('2026-10-19'), noBmNoGas('2026-10-20'), noBmNoGas('2026-10-21')];
    expect(evaluate(rows, '2026-10-21')).toEqual([]);
  });

  it('no live row for D → nothing', () => {
    expect(evaluate([row('2026-10-23', { pain: 9 })])).toEqual([]);
    expect(evaluate([])).toEqual([]);
  });
});

describe('datesToReevaluate (B5)', () => {
  it('bowel: runs ending in [d, d + 2] ∩ [today − 2, today]', () => {
    expect(datesToReevaluate('2026-10-24', TODAY, BOWEL)).toEqual(['2026-10-24']);
    expect(datesToReevaluate('2026-10-23', TODAY, BOWEL)).toEqual(['2026-10-23', '2026-10-24']);
    expect(datesToReevaluate('2026-10-22', TODAY, BOWEL)).toEqual(['2026-10-22', '2026-10-23', '2026-10-24']);
    expect(datesToReevaluate('2026-10-21', TODAY, BOWEL)).toEqual(['2026-10-22', '2026-10-23']);
    expect(datesToReevaluate('2026-10-20', TODAY, BOWEL)).toEqual(['2026-10-22']);
    expect(datesToReevaluate('2026-10-19', TODAY, BOWEL)).toEqual([]);
  });

  it('ostomy only (N = 1): just the edited date, if recent', () => {
    expect(datesToReevaluate('2026-10-23', TODAY, OSTOMY)).toEqual(['2026-10-23']);
    expect(datesToReevaluate('2026-10-21', TODAY, OSTOMY)).toEqual([]);
  });

  it('both modules use the longer bowel window; month boundary', () => {
    expect(datesToReevaluate('2026-10-31', '2026-11-01', BOTH)).toEqual(['2026-10-31', '2026-11-01']);
  });
});
