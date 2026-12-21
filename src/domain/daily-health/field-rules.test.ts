import { describe, expect, it } from 'vitest';
import { DailyHealthSchema } from '../schemas/daily-health';
import { buildDailyHealth } from '../../test/factories/daily-health';
import { flOzToMl, mlToFlOz, toCelsius, toKg } from '../units/convert';
import {
  clearBristolWhenNoBm,
  gasChoiceOf,
  gasTriState,
  isTemperatureInRange,
  isValidSleepHours,
  isWeightInRange,
  volumeFromMl,
  volumeToMl,
} from './field-rules';

describe('unit conversions (B7)', () => {
  it('toKg and toCelsius', () => {
    expect(toKg(68.2, 'kg')).toBe(68.2);
    expect(toKg(150, 'lb')).toBeCloseTo(68.0389, 4);
    expect(toCelsius(38.3, 'c')).toBe(38.3);
    expect(toCelsius(212, 'f')).toBeCloseTo(100, 10);
    expect(toCelsius(100.4, 'f')).toBeCloseTo(38, 10);
  });
});

describe('T15 — fl oz ↔ ml volume (AC15)', () => {
  it('10 fl oz → 296 ml (integer) and back to 10 fl oz', () => {
    expect(flOzToMl(10)).toBe(296);
    expect(mlToFlOz(296)).toBe(10);
    expect(volumeToMl(10, 'fl_oz')).toBe(296);
    expect(volumeFromMl(296, 'fl_oz')).toBe(10);
  });

  it('ml entries are stored as integer ml and shown unchanged', () => {
    expect(volumeToMl(250, 'ml')).toBe(250);
    expect(volumeToMl(250.4, 'ml')).toBe(250);
    expect(volumeFromMl(250, 'ml')).toBe(250);
  });

  it('every 0.1-step fl oz entry up to the 5,000 ml cap round-trips', () => {
    for (let tenths = 0; tenths <= 1690; tenths += 1) {
      const flOz = tenths / 10;
      expect(volumeFromMl(volumeToMl(flOz, 'fl_oz'), 'fl_oz')).toBe(flOz);
    }
  });
});

describe('T16 unit part — weight range 20–300 kg equivalent (AC16)', () => {
  it('kg and lb edges', () => {
    expect(isWeightInRange({ value: 20, unit: 'kg' })).toBe(true);
    expect(isWeightInRange({ value: 300, unit: 'kg' })).toBe(true);
    expect(isWeightInRange({ value: 19.9, unit: 'kg' })).toBe(false);
    expect(isWeightInRange({ value: 300.1, unit: 'kg' })).toBe(false);
    // 20 kg = 44.09 lb; 300 kg = 661.39 lb.
    expect(isWeightInRange({ value: 44.1, unit: 'lb' })).toBe(true);
    expect(isWeightInRange({ value: 44, unit: 'lb' })).toBe(false);
    expect(isWeightInRange({ value: 661.3, unit: 'lb' })).toBe(true);
    expect(isWeightInRange({ value: 661.4, unit: 'lb' })).toBe(false);
    expect(isWeightInRange({ value: Number.NaN, unit: 'kg' })).toBe(false);
  });
});

describe('T17 unit part — temperature range 34–43 °C equivalent (AC17)', () => {
  it('°C and °F edges', () => {
    expect(isTemperatureInRange({ value: 34, unit: 'c' })).toBe(true);
    expect(isTemperatureInRange({ value: 43, unit: 'c' })).toBe(true);
    expect(isTemperatureInRange({ value: 33.9, unit: 'c' })).toBe(false);
    expect(isTemperatureInRange({ value: 43.1, unit: 'c' })).toBe(false);
    expect(isTemperatureInRange({ value: 93.2, unit: 'f' })).toBe(true);
    expect(isTemperatureInRange({ value: 109.4, unit: 'f' })).toBe(true);
    expect(isTemperatureInRange({ value: 93.1, unit: 'f' })).toBe(false);
    expect(isTemperatureInRange({ value: 109.5, unit: 'f' })).toBe(false);
  });

  it('agrees with the schema at every 0.1 step around the edges', () => {
    const accepts = (temperature: { value: number; unit: 'c' | 'f' }) =>
      DailyHealthSchema.safeParse({ ...buildDailyHealth(), temperature }).success;
    for (const unit of ['c', 'f'] as const) {
      const [lo, hi] = unit === 'c' ? [33, 44] : [92, 111];
      for (let tenths = lo * 10; tenths <= hi * 10; tenths += 1) {
        const temperature = { value: tenths / 10, unit };
        expect(isTemperatureInRange(temperature)).toBe(accepts(temperature));
      }
    }
  });
});

describe('sleep hours (AC8)', () => {
  it('0–24 in steps of 0.25', () => {
    for (const h of [0, 0.25, 0.5, 7.5, 7.75, 23.75, 24]) expect(isValidSleepHours(h)).toBe(true);
    for (const h of [-0.25, 7.3, 7.1, 24.25, Number.NaN]) expect(isValidSleepHours(h)).toBe(false);
  });
});

describe('T12 — gas tri-state (AC12)', () => {
  it('Yes / No / unanswered → true / false / absent, and back', () => {
    expect(gasTriState('yes')).toBe(true);
    expect(gasTriState('no')).toBe(false);
    expect(gasTriState('unset')).toBeUndefined();
    expect(gasChoiceOf(true)).toBe('yes');
    expect(gasChoiceOf(false)).toBe('no');
    expect(gasChoiceOf(undefined)).toBe('unset');
  });
});

describe('T11 unit part — bmCount 0 clears Bristol (AC11, DM-006-2)', () => {
  it('bmCount 0 sets bristolType to undefined (clears in a patch)', () => {
    const cleared = clearBristolWhenNoBm({ bmCount: 0, bristolType: 4 });
    expect(cleared).toEqual({ bmCount: 0, bristolType: undefined });
    expect('bristolType' in cleared).toBe(true);
    expect(clearBristolWhenNoBm({ bmCount: 0 })).toEqual({ bmCount: 0, bristolType: undefined });
  });

  it('other counts or no count leave the input unchanged', () => {
    const patch = { bmCount: 2, bristolType: 4 };
    expect(clearBristolWhenNoBm(patch)).toBe(patch);
    const noCount = { bristolType: 5 };
    expect(clearBristolWhenNoBm(noCount)).toBe(noCount);
    const other: { pain: number; bmCount?: number } = { pain: 3 };
    expect(clearBristolWhenNoBm(other)).toEqual({ pain: 3 });
  });
});
