import { describe, expect, it } from 'vitest';
import partialFixture from '../../test/fixtures/export/v1-profile-partial.json';
import fullFixture from '../../test/fixtures/export/v1-profile-full.json';
import { ExportEnvelopeV1Schema } from './export-envelope';
import {
  CareTeamMemberSchema,
  PROFILE_ISSUES,
  PatientProfileSchema,
  normalizeProfileFields,
  type PatientProfileInput,
} from './patient-profile';

const base = {
  id: 'patient-profile',
  createdAt: '2026-10-20T09:00:00.000Z',
  updatedAt: '2026-10-20T09:00:00.000Z',
  tz: 'America/Chicago',
  schemaVersion: 1,
} as const;

const member = { id: '3b241101-e2bb-4255-8caf-4136c566a962', name: 'Dr. A. Rivera', role: 'surgeon', phone: '555-0100' };

function issues(input: Partial<PatientProfileInput>): string[] {
  const result = PatientProfileSchema.safeParse({ ...base, ...input });
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
}

describe('PatientProfileSchema', () => {
  it('parses a profile with every clinical field absent and fills empty lists', () => {
    expect(PatientProfileSchema.parse(base)).toEqual({
      ...base,
      allergies: [],
      intolerances: [],
      preferences: [],
      careTeam: [],
    });
  });

  it('requires the fixed singleton id and rejects unknown keys', () => {
    expect(PatientProfileSchema.safeParse({ ...base, id: '3b241101-e2bb-4255-8caf-4136c566a962' }).success).toBe(false);
    expect(PatientProfileSchema.safeParse({ ...base, nickname: 'x' }).success).toBe(false);
  });

  it('accepts every procedure code and rejects unknown ones', () => {
    for (const code of ['lar', 'colectomy', 'apr', 'whipple', 'hysterectomy'] as const) {
      expect(PatientProfileSchema.safeParse({ ...base, procedureType: code }).success).toBe(true);
    }
    expect(PatientProfileSchema.safeParse({ ...base, procedureType: 'appendectomy' }).success).toBe(false);
  });

  describe('procedureOther (required iff procedureType = other)', () => {
    it('rejects Other without a procedure name', () => {
      expect(issues({ procedureType: 'other' })).toEqual([PROFILE_ISSUES.procedureOtherRequired]);
    });

    it('rejects a blank or over-long procedure name', () => {
      expect(PatientProfileSchema.safeParse({ ...base, procedureType: 'other', procedureOther: '   ' }).success).toBe(false);
      expect(PatientProfileSchema.safeParse({ ...base, procedureType: 'other', procedureOther: 'x'.repeat(121) }).success).toBe(false);
    });

    it('stores a trimmed name of 1–120 chars', () => {
      const parsed = PatientProfileSchema.parse({ ...base, procedureType: 'other', procedureOther: '  Ileocecal resection ' });
      expect(parsed.procedureOther).toBe('Ileocecal resection');
      expect(PatientProfileSchema.safeParse({ ...base, procedureType: 'other', procedureOther: 'x'.repeat(120) }).success).toBe(true);
    });

    it('rejects a procedure name with any other procedure or none', () => {
      expect(issues({ procedureType: 'lar', procedureOther: 'Something' })).toEqual([PROFILE_ISSUES.procedureOtherNotAllowed]);
      expect(issues({ procedureOther: 'Something' })).toEqual([PROFILE_ISSUES.procedureOtherNotAllowed]);
    });
  });

  describe('date order', () => {
    it('rejects a discharge date before the surgery date', () => {
      expect(issues({ surgeryDate: '2026-10-12', dischargeDate: '2026-10-11' })).toEqual([PROFILE_ISSUES.dischargeBeforeSurgery]);
    });

    it('accepts discharge on or after surgery, and either date alone', () => {
      expect(issues({ surgeryDate: '2026-10-12', dischargeDate: '2026-10-12' })).toEqual([]);
      expect(issues({ surgeryDate: '2026-10-12', dischargeDate: '2026-10-17' })).toEqual([]);
      expect(issues({ dischargeDate: '2026-10-17' })).toEqual([]);
      expect(issues({ surgeryDate: '2026-10-12' })).toEqual([]);
    });

    it('rejects a planned reversal date before the surgery date', () => {
      expect(
        issues({ surgeryDate: '2026-10-12', ostomy: 'ileostomy', ostomyTemporary: true, plannedReversalDate: '2026-10-01' }),
      ).toEqual([PROFILE_ISSUES.reversalBeforeSurgery]);
      expect(
        issues({ surgeryDate: '2026-10-12', ostomy: 'ileostomy', ostomyTemporary: true, plannedReversalDate: '2026-10-12' }),
      ).toEqual([]);
    });

    it('rejects invalid calendar dates', () => {
      expect(PatientProfileSchema.safeParse({ ...base, surgeryDate: '2026-02-30' }).success).toBe(false);
      expect(PatientProfileSchema.safeParse({ ...base, surgeryDate: '12/10/2026' }).success).toBe(false);
    });
  });

  describe('ostomy dependent fields', () => {
    it('rejects ostomyTemporary when ostomy is none', () => {
      expect(issues({ ostomy: 'none', ostomyTemporary: false })).toEqual([PROFILE_ISSUES.ostomyTemporaryNotAllowed]);
    });

    it('allows ostomyTemporary true/false or unanswered with colostomy and ileostomy', () => {
      expect(issues({ ostomy: 'colostomy', ostomyTemporary: true })).toEqual([]);
      expect(issues({ ostomy: 'ileostomy', ostomyTemporary: false })).toEqual([]);
      expect(issues({ ostomy: 'ileostomy' })).toEqual([]);
    });

    it('rejects a planned reversal date unless ostomyTemporary is true', () => {
      expect(issues({ ostomy: 'ileostomy', plannedReversalDate: '2027-01-15' })).toEqual([PROFILE_ISSUES.reversalNotAllowed]);
      expect(issues({ ostomy: 'ileostomy', ostomyTemporary: false, plannedReversalDate: '2027-01-15' })).toEqual([
        PROFILE_ISSUES.reversalNotAllowed,
      ]);
      expect(issues({ ostomy: 'ileostomy', ostomyTemporary: true, plannedReversalDate: '2027-01-15' })).toEqual([]);
    });
  });

  describe('constraint lists', () => {
    it('trims entries and rejects blank or over-60-char entries', () => {
      expect(PatientProfileSchema.parse({ ...base, allergies: ['  Kiwi '] }).allergies).toEqual(['Kiwi']);
      expect(PatientProfileSchema.safeParse({ ...base, allergies: ['  '] }).success).toBe(false);
      expect(PatientProfileSchema.safeParse({ ...base, intolerances: ['x'.repeat(61)] }).success).toBe(false);
      expect(PatientProfileSchema.safeParse({ ...base, preferences: ['x'.repeat(60)] }).success).toBe(true);
    });

    it('accepts 50 entries and rejects the 51st', () => {
      const fifty = Array.from({ length: 50 }, (_, i) => `food ${i + 1}`);
      for (const list of ['allergies', 'intolerances', 'preferences'] as const) {
        expect(PatientProfileSchema.safeParse({ ...base, [list]: fifty }).success).toBe(true);
        expect(PatientProfileSchema.safeParse({ ...base, [list]: [...fifty, 'food 51'] }).success).toBe(false);
      }
    });
  });

  describe('careTeam', () => {
    it('accepts 20 members and rejects the 21st', () => {
      const twenty = Array.from({ length: 20 }, (_, i) => ({
        ...member,
        id: `3b241101-e2bb-4255-8caf-${String(i).padStart(12, '0')}`,
      }));
      expect(PatientProfileSchema.safeParse({ ...base, careTeam: twenty }).success).toBe(true);
      expect(
        PatientProfileSchema.safeParse({ ...base, careTeam: [...twenty, { ...member, id: '3b241101-e2bb-4255-8caf-999999999999' }] })
          .success,
      ).toBe(false);
    });
  });
});

describe('CareTeamMemberSchema', () => {
  const parse = (overrides: Record<string, unknown>) => CareTeamMemberSchema.safeParse({ ...member, ...overrides });

  it('accepts a preset role code or free-text role and trims text', () => {
    expect(parse({}).success).toBe(true);
    const parsed = CareTeamMemberSchema.parse({ ...member, name: ' Sam Lee ', role: ' Stoma nurse ' });
    expect(parsed.name).toBe('Sam Lee');
    expect(parsed.role).toBe('Stoma nurse');
  });

  it('requires a UUID id and rejects unknown keys', () => {
    expect(parse({ id: 'member-1' }).success).toBe(false);
    expect(parse({ email: 'x@example.com' }).success).toBe(false);
  });

  it('enforces name 1–80 and role 1–60', () => {
    expect(parse({ name: '' }).success).toBe(false);
    expect(parse({ name: 'x'.repeat(80) }).success).toBe(true);
    expect(parse({ name: 'x'.repeat(81) }).success).toBe(false);
    expect(parse({ role: '  ' }).success).toBe(false);
    expect(parse({ role: 'x'.repeat(60) }).success).toBe(true);
    expect(parse({ role: 'x'.repeat(61) }).success).toBe(false);
  });

  it('accepts digits, spaces and +()- in 3–30 chars', () => {
    expect(parse({ phone: '+1 (555) 010-0199' }).success).toBe(true);
    expect(parse({ phone: '911' }).success).toBe(true);
    expect(parse({ phone: '1'.repeat(30) }).success).toBe(true);
    expect(parse({ phone: '1'.repeat(31) }).success).toBe(false);
    expect(parse({ phone: '12' }).success).toBe(false);
  });

  it('rejects letters and other characters', () => {
    const result = parse({ phone: '555-CALL' });
    expect(result.success).toBe(false);
    expect(result.success ? [] : result.error.issues.map((i) => i.message)).toContain(PROFILE_ISSUES.phoneFormat);
    expect(parse({ phone: '555.0100' }).success).toBe(false);
  });

  it('rejects a phone with fewer than 3 digits', () => {
    const result = parse({ phone: '(1) -2' });
    expect(result.success).toBe(false);
    expect(result.success ? [] : result.error.issues.map((i) => i.message)).toEqual([PROFILE_ISSUES.phoneDigits]);
  });
});

describe('normalizeProfileFields (AC9)', () => {
  it('removes ostomyTemporary and plannedReversalDate when ostomy is none', () => {
    expect(
      normalizeProfileFields({ ostomy: 'none', ostomyTemporary: true, plannedReversalDate: '2027-01-15', surgeryDate: '2026-10-12' }),
    ).toEqual({ ostomy: 'none', surgeryDate: '2026-10-12' });
  });

  it('removes plannedReversalDate when ostomyTemporary is not true', () => {
    expect(normalizeProfileFields({ ostomy: 'ileostomy', ostomyTemporary: false, plannedReversalDate: '2027-01-15' })).toEqual({
      ostomy: 'ileostomy',
      ostomyTemporary: false,
    });
    expect(normalizeProfileFields({ ostomy: 'colostomy', plannedReversalDate: '2027-01-15' })).toEqual({ ostomy: 'colostomy' });
  });

  it('keeps a temporary ostomy with its reversal date', () => {
    const input = { ostomy: 'ileostomy', ostomyTemporary: true, plannedReversalDate: '2027-01-15' } as const;
    expect(normalizeProfileFields(input)).toEqual(input);
  });

  it('does not mutate its input, and the result passes the schema', () => {
    const input = { ...base, ostomy: 'none', ostomyTemporary: false, plannedReversalDate: '2027-01-15' } as const;
    const normalized = normalizeProfileFields(input);
    expect(input.ostomyTemporary).toBe(false);
    expect(PatientProfileSchema.safeParse(input).success).toBe(false);
    expect(PatientProfileSchema.safeParse(normalized).success).toBe(true);
  });
});

describe('export fixtures', () => {
  it('v1-profile-partial.json (skipped steps) parses', () => {
    const envelope = ExportEnvelopeV1Schema.parse(partialFixture);
    expect(envelope.tables.profile[0]?.surgeryDate).toBe('2026-10-12');
    expect(envelope.tables.profile[0]?.ostomy).toBeUndefined();
  });

  it('v1-profile-full.json parses with every profile field and dayCounters', () => {
    const envelope = ExportEnvelopeV1Schema.parse(fullFixture);
    const profile = envelope.tables.profile[0];
    expect(profile?.careTeam).toHaveLength(2);
    expect(profile?.plannedReversalDate).toBe('2027-01-15');
    expect(envelope.tables.settings[0]?.dayCounters).toEqual({ sinceSurgery: true, atHome: false });
  });
});
