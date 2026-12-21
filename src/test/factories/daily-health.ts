import { DailyHealthSchema, type DailyHealth, type DailyHealthInput } from '../../domain/schemas/daily-health';

/** Common fields only; every builder adds at least one measure (a row needs ≥ 1, DM-006-2). */
const COMMON = {
  id: '8e7d6c5b-4a39-4281-9f0e-1d2c3b4a5968',
  createdAt: '2026-10-25T01:30:00.000Z',
  updatedAt: '2026-10-25T01:30:00.000Z',
  tz: 'America/Chicago',
  schemaVersion: 1,
  localDate: '2026-10-24',
} satisfies Partial<DailyHealthInput>;

/** A valid synthetic check-in with the five scales (Oct 24, Chicago), parsed through the real schema. */
export function buildDailyHealth(overrides: Partial<DailyHealthInput> = {}): DailyHealth {
  return DailyHealthSchema.parse({ ...COMMON, overall: 6, energy: 5, pain: 3, mood: 6, appetite: 4, ...overrides });
}

/** Bowel module row: sleep, 2 BMs, Bristol 4, gas passed. */
export function buildBowelDailyHealth(overrides: Partial<DailyHealthInput> = {}): DailyHealth {
  return DailyHealthSchema.parse({
    ...COMMON,
    sleepHours: 7.5,
    sleepQuality: 3,
    bmCount: 2,
    bristolType: 4,
    gasPassed: true,
    ...overrides,
  });
}

/** Ostomy module row: 5 emptyings of paste-like output, 900 ml, gas passed. */
export function buildOstomyDailyHealth(overrides: Partial<DailyHealthInput> = {}): DailyHealth {
  return DailyHealthSchema.parse({
    ...COMMON,
    ostomyOutput: { emptyings: 5, consistency: 'paste', volumeMl: 900 },
    gasPassed: true,
    ...overrides,
  });
}

/** Row with a fluid override, weight and temperature as entered. */
export function buildOverrideDailyHealth(overrides: Partial<DailyHealthInput> = {}): DailyHealth {
  return DailyHealthSchema.parse({
    ...COMMON,
    fluidMlOverride: 1200,
    weight: { value: 68.2, unit: 'kg' },
    temperature: { value: 37.1, unit: 'c' },
    ...overrides,
  });
}

/** Row with only notes (notes alone count as a measure). */
export function buildNotesOnlyDailyHealth(overrides: Partial<DailyHealthInput> = {}): DailyHealth {
  return DailyHealthSchema.parse({
    ...COMMON,
    notes: 'Short walk to the mailbox; tired in the afternoon.',
    ...overrides,
  });
}
