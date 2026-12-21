import { describe, expect, it } from 'vitest';
import { BaseEntitySchema, IanaTz, Instant, LocalDate, NameText, Score10 } from './common';
import { MealSchema } from './meal';
import { PatientProfileSchema } from './patient-profile';

const base = {
  id: '0f8fad5b-d9cb-469f-a165-70867728950e',
  createdAt: '2026-10-24T13:05:00.000Z',
  updatedAt: '2026-10-24T13:05:00.000Z',
  tz: 'America/Chicago',
  schemaVersion: 1,
};

describe('LocalDate', () => {
  it.each(['2026-10-24', '2024-02-29', '2000-02-29', '2026-12-31'])('accepts %s', (value) => {
    expect(LocalDate.safeParse(value).success).toBe(true);
  });

  it.each(['2026-02-30', '2026-02-29', '1900-02-29', '2026-13-01', '2026-00-10', '2026-04-31', '2026-1-01', '2026-10-24T00:00'])(
    'rejects %s',
    (value) => {
      expect(LocalDate.safeParse(value).success).toBe(false);
    },
  );
});

describe('Instant', () => {
  it('accepts UTC with milliseconds', () => {
    expect(Instant.safeParse('2026-10-24T13:05:00.000Z').success).toBe(true);
  });

  it.each(['2026-10-24T13:05:00Z', '2026-10-24T13:05:00.000+02:00', '2026-10-24'])('rejects %s', (value) => {
    expect(Instant.safeParse(value).success).toBe(false);
  });
});

describe('IanaTz', () => {
  it.each(['America/Chicago', 'Europe/Berlin', 'UTC'])('accepts %s', (value) => {
    expect(IanaTz.safeParse(value).success).toBe(true);
  });

  it.each(['Mars/Olympus', '', 'not a zone'])('rejects %j', (value) => {
    expect(IanaTz.safeParse(value).success).toBe(false);
  });
});

describe('Score10 and text limits', () => {
  it('bounds scores to integers 0–10', () => {
    expect(Score10.safeParse(0).success).toBe(true);
    expect(Score10.safeParse(10).success).toBe(true);
    expect(Score10.safeParse(11).success).toBe(false);
    expect(Score10.safeParse(2.5).success).toBe(false);
  });

  it('trims names and limits them to 120 characters', () => {
    expect(NameText.parse('  Toast  ')).toBe('Toast');
    expect(NameText.safeParse('x'.repeat(121)).success).toBe(false);
    expect(NameText.safeParse('   ').success).toBe(false);
  });
});

describe('BaseEntitySchema (strict)', () => {
  it('accepts the common fields', () => {
    expect(BaseEntitySchema.parse(base)).toEqual(base);
  });

  it('rejects unknown keys', () => {
    expect(BaseEntitySchema.safeParse({ ...base, extra: true }).success).toBe(false);
  });

  it('rejects a non-UUID id and a schemaVersion below 1', () => {
    expect(BaseEntitySchema.safeParse({ ...base, id: 'abc' }).success).toBe(false);
    expect(BaseEntitySchema.safeParse({ ...base, schemaVersion: 0 }).success).toBe(false);
  });

  it('entity stubs are strict too', () => {
    expect(MealSchema.safeParse({ ...base, notes: 'x' }).success).toBe(false);
  });

  it('the profile stub requires the fixed singleton id', () => {
    expect(PatientProfileSchema.safeParse({ ...base, id: 'patient-profile' }).success).toBe(true);
    expect(PatientProfileSchema.safeParse(base).success).toBe(false);
  });
});
