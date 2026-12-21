import { describe, expect, it } from 'vitest';
import { SettingsSchema } from './settings';

const minimal = {
  id: 'settings',
  createdAt: '2026-10-24T13:05:00.000Z',
  updatedAt: '2026-10-24T13:05:00.000Z',
  tz: 'Europe/Berlin',
  schemaVersion: 1,
  units: { weight: 'kg', temperature: 'c', fluid: 'ml', distance: 'km' },
};

describe('SettingsSchema', () => {
  it('fills defaults, including theme "system" when theme is absent', () => {
    expect(SettingsSchema.parse(minimal)).toEqual({
      ...minimal,
      theme: 'system',
      dayCounters: { sinceSurgery: true, atHome: true },
      reactionWindowMinutes: 360,
      hiddenSymptomCodes: [],
      modules: {},
      ai: { enabled: false, sendConstraints: false },
    });
  });

  it('keeps an explicit theme', () => {
    expect(SettingsSchema.parse({ ...minimal, theme: 'dark' }).theme).toBe('dark');
  });

  it('requires the fixed id "settings"', () => {
    expect(SettingsSchema.safeParse({ ...minimal, id: '0f8fad5b-d9cb-469f-a165-70867728950e' }).success).toBe(false);
  });

  it('rejects unknown keys, unknown module ids and an out-of-range linking window', () => {
    expect(SettingsSchema.safeParse({ ...minimal, extra: true }).success).toBe(false);
    expect(SettingsSchema.safeParse({ ...minimal, modules: { medications: true } }).success).toBe(false);
    expect(SettingsSchema.safeParse({ ...minimal, reactionWindowMinutes: 30 }).success).toBe(false);
    expect(SettingsSchema.safeParse({ ...minimal, ai: { enabled: false, sendConstraints: false, key: 'x' } }).success).toBe(false);
  });

  it('defaults dayCounters to both on when absent (older rows and envelopes)', () => {
    expect(SettingsSchema.parse(minimal).dayCounters).toEqual({ sinceSurgery: true, atHome: true });
  });

  it('keeps explicit dayCounters and rejects partial or unknown dayCounters keys', () => {
    expect(SettingsSchema.parse({ ...minimal, dayCounters: { sinceSurgery: false, atHome: true } }).dayCounters).toEqual({
      sinceSurgery: false,
      atHome: true,
    });
    expect(SettingsSchema.safeParse({ ...minimal, dayCounters: { sinceSurgery: true } }).success).toBe(false);
    expect(
      SettingsSchema.safeParse({ ...minimal, dayCounters: { sinceSurgery: true, atHome: true, other: true } }).success,
    ).toBe(false);
  });

  it('accepts module overrides for known modules', () => {
    expect(SettingsSchema.parse({ ...minimal, modules: { ostomy: true, bowel: false } }).modules).toEqual({
      ostomy: true,
      bowel: false,
    });
  });

  it('hiddenSymptomCodes defaults to [] and holds built-in codes or custom:<id> (spec 005 DM-005-5)', () => {
    const codes = ['lower_gi.bloating', 'pain_site.bleeding', 'custom:6f5e4d3c-2b1a-4098-8776-655443322110'];
    expect(SettingsSchema.parse(minimal).hiddenSymptomCodes).toEqual([]);
    expect(SettingsSchema.parse({ ...minimal, hiddenSymptomCodes: codes }).hiddenSymptomCodes).toEqual(codes);
    expect(SettingsSchema.safeParse({ ...minimal, hiddenSymptomCodes: ['Bloating'] }).success).toBe(false);
  });

  it('keeps the 60–1440 linking-window range so imported non-UI values stay valid (spec 005 DM-005-7)', () => {
    for (const minutes of [60, 240, 360, 480, 720, 90, 1440]) {
      expect(SettingsSchema.parse({ ...minimal, reactionWindowMinutes: minutes }).reactionWindowMinutes).toBe(minutes);
    }
    expect(SettingsSchema.safeParse({ ...minimal, reactionWindowMinutes: 59 }).success).toBe(false);
    expect(SettingsSchema.safeParse({ ...minimal, reactionWindowMinutes: 1441 }).success).toBe(false);
    expect(SettingsSchema.safeParse({ ...minimal, reactionWindowMinutes: 360.5 }).success).toBe(false);
  });
});
