import { describe, expect, it } from 'vitest';
import {
  buildBowelDailyHealth,
  buildDailyHealth,
  buildNotesOnlyDailyHealth,
  buildOstomyDailyHealth,
  buildOverrideDailyHealth,
} from '../../test/factories/daily-health';
import { DAILY_HEALTH_ISSUES, DAILY_HEALTH_MEASURE_KEYS, DailyHealthSchema, hasAnyMeasure } from './daily-health';

const common = {
  id: '8e7d6c5b-4a39-4281-9f0e-1d2c3b4a5968',
  createdAt: '2026-10-25T01:30:00.000Z',
  updatedAt: '2026-10-25T01:30:00.000Z',
  tz: 'America/Chicago',
  schemaVersion: 1,
  localDate: '2026-10-24',
};

function issues(input: Record<string, unknown>): string[] {
  const result = DailyHealthSchema.safeParse({ ...common, ...input });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
}
const ok = (input: Record<string, unknown>) => expect(issues(input)).toEqual([]);
const bad = (input: Record<string, unknown>) => expect(issues(input)).not.toEqual([]);

describe('DailyHealthSchema (DATA_MODEL §3.9, spec 006 §Data, DM-006-1/2)', () => {
  it('factories build valid scale, bowel, ostomy, override and notes-only rows', () => {
    expect(buildDailyHealth().overall).toBe(6);
    expect(buildBowelDailyHealth().bristolType).toBe(4);
    expect(buildOstomyDailyHealth().ostomyOutput).toEqual({ emptyings: 5, consistency: 'paste', volumeMl: 900 });
    expect(buildOverrideDailyHealth().fluidMlOverride).toBe(1200);
    const notesOnly = buildNotesOnlyDailyHealth();
    expect(DAILY_HEALTH_MEASURE_KEYS.filter((key) => notesOnly[key] !== undefined)).toEqual(['notes']);
  });

  it('is strict and requires a valid localDate', () => {
    bad({ overall: 5, extra: 1 });
    bad({ overall: 5, fluidMlAuto: 900 });
    bad({ overall: 5, localDate: '2026-02-30' });
    const input: Record<string, unknown> = { ...common, overall: 5 };
    delete input.localDate;
    expect(DailyHealthSchema.safeParse(input).success).toBe(false);
  });

  it('rejects a row with no measure; notes alone count (DM-006-2, AC5)', () => {
    expect(issues({})).toEqual([`:${DAILY_HEALTH_ISSUES.noMeasure}`]);
    ok({ notes: 'Felt OK' });
    bad({ notes: '   ' });
    for (const [key, value] of [
      ['overall', 0],
      ['sleepHours', 0],
      ['bmCount', 0],
      ['gasPassed', false],
      ['fluidMlOverride', 0],
      ['ostomyOutput', { emptyings: 0 }],
    ] as const) {
      ok({ [key]: value });
    }
    expect(hasAnyMeasure({})).toBe(false);
    expect(hasAnyMeasure({ gasPassed: false })).toBe(true);
    expect(hasAnyMeasure({ notes: undefined })).toBe(false);
  });

  it('scales are integers 0–10', () => {
    for (const key of ['overall', 'energy', 'pain', 'mood', 'appetite']) {
      ok({ [key]: 0 });
      ok({ [key]: 10 });
      bad({ [key]: -1 });
      bad({ [key]: 11 });
      bad({ [key]: 5.5 });
    }
  });

  it('sleepHours 0–24 in steps of 0.25 (AC8)', () => {
    for (const h of [0, 0.25, 7.5, 7.75, 24]) ok({ sleepHours: h });
    expect(issues({ sleepHours: 7.3 })).toEqual([`sleepHours:${DAILY_HEALTH_ISSUES.sleepHoursStep}`]);
    bad({ sleepHours: -0.25 });
    bad({ sleepHours: 24.25 });
  });

  it('sleepQuality is int 1–4 (DM-006-1, AC9)', () => {
    for (const q of [1, 2, 3, 4]) ok({ sleepQuality: q });
    bad({ sleepQuality: 0 });
    bad({ sleepQuality: 5 });
    bad({ sleepQuality: 2.5 });
  });

  it('bmCount 0–30; bristolType 1–7 and absent when bmCount = 0 (AC10, AC11)', () => {
    ok({ bmCount: 0 });
    ok({ bmCount: 30 });
    bad({ bmCount: 31 });
    bad({ bmCount: -1 });
    bad({ bmCount: 1.5 });
    ok({ bmCount: 1, bristolType: 1 });
    ok({ bmCount: 1, bristolType: 7 });
    bad({ bmCount: 1, bristolType: 0 });
    bad({ bmCount: 1, bristolType: 8 });
    expect(issues({ bmCount: 0, bristolType: 4 })).toEqual([`bristolType:${DAILY_HEALTH_ISSUES.bristolWithoutBm}`]);
    ok({ bristolType: 4 });
  });

  it('gasPassed is boolean; absent = not answered (AC12)', () => {
    ok({ gasPassed: true });
    ok({ gasPassed: false });
    bad({ gasPassed: 'unsure' });
    bad({ gasPassed: null });
  });

  it('ostomyOutput: codes, ranges, strict, and omitted when empty (AC13)', () => {
    for (const c of ['liquid', 'thick_liquid', 'paste', 'formed']) ok({ ostomyOutput: { consistency: c } });
    bad({ ostomyOutput: { consistency: 'watery' } });
    bad({ ostomyOutput: { consistency: 'thick' } });
    ok({ ostomyOutput: { emptyings: 0 } });
    ok({ ostomyOutput: { emptyings: 30 } });
    bad({ ostomyOutput: { emptyings: 31 } });
    ok({ ostomyOutput: { volumeMl: 0 } });
    ok({ ostomyOutput: { volumeMl: 5000 } });
    bad({ ostomyOutput: { volumeMl: 5001 } });
    bad({ ostomyOutput: { volumeMl: 296.5 } });
    expect(issues({ overall: 5, ostomyOutput: {} })).toEqual([`ostomyOutput:${DAILY_HEALTH_ISSUES.ostomyOutputEmpty}`]);
    bad({ ostomyOutput: { bagEmptiedCount: 2 } });
  });

  it('weight 20–300 kg equivalent in either unit, one decimal (AC16)', () => {
    ok({ weight: { value: 20, unit: 'kg' } });
    ok({ weight: { value: 300, unit: 'kg' } });
    expect(issues({ weight: { value: 19.9, unit: 'kg' } })).toEqual([
      `weight.value:${DAILY_HEALTH_ISSUES.weightOutOfRange}`,
    ]);
    bad({ weight: { value: 300.1, unit: 'kg' } });
    // 20 kg = 44.09 lb; 300 kg = 661.39 lb.
    ok({ weight: { value: 44.1, unit: 'lb' } });
    bad({ weight: { value: 44, unit: 'lb' } });
    ok({ weight: { value: 661.3, unit: 'lb' } });
    bad({ weight: { value: 661.4, unit: 'lb' } });
    ok({ weight: { value: 68.2, unit: 'kg' } });
    expect(issues({ weight: { value: 68.25, unit: 'kg' } })).toEqual([
      `weight.value:${DAILY_HEALTH_ISSUES.oneDecimal}`,
    ]);
    bad({ weight: { value: 68, unit: 'st' } });
    bad({ weight: { value: 68 } });
  });

  it('temperature 34–43 °C equivalent (93.2–109.4 °F), one decimal, unit kept (AC17)', () => {
    ok({ temperature: { value: 34, unit: 'c' } });
    ok({ temperature: { value: 43, unit: 'c' } });
    bad({ temperature: { value: 33.9, unit: 'c' } });
    expect(issues({ temperature: { value: 43.1, unit: 'c' } })).toEqual([
      `temperature.value:${DAILY_HEALTH_ISSUES.temperatureOutOfRange}`,
    ]);
    ok({ temperature: { value: 93.2, unit: 'f' } });
    ok({ temperature: { value: 109.4, unit: 'f' } });
    bad({ temperature: { value: 93.1, unit: 'f' } });
    bad({ temperature: { value: 109.5, unit: 'f' } });
    bad({ temperature: { value: 38.25, unit: 'c' } });
    const parsed = DailyHealthSchema.parse({ ...common, temperature: { value: 101, unit: 'f' } });
    expect(parsed.temperature).toEqual({ value: 101, unit: 'f' });
  });

  it('fluidMlOverride is int 0–10,000 (AC19)', () => {
    ok({ fluidMlOverride: 0 });
    ok({ fluidMlOverride: 10000 });
    bad({ fluidMlOverride: 10001 });
    bad({ fluidMlOverride: 1200.5 });
    bad({ fluidMlOverride: -1 });
  });

  it('notes ≤ 2,000 characters (AC21)', () => {
    ok({ notes: 'a'.repeat(2000) });
    bad({ notes: 'a'.repeat(2001) });
  });
});
