import { SETTINGS_ID, SettingsSchema, type Settings, type SettingsInput } from '../../domain/schemas/settings';

/** A valid Settings row, parsed through the real schema (testing.md: factories parse through Zod). */
export function buildSettings(overrides: Partial<SettingsInput> = {}): Settings {
  return SettingsSchema.parse({
    id: SETTINGS_ID,
    createdAt: '2026-10-24T13:05:00.000Z',
    updatedAt: '2026-10-24T13:05:00.000Z',
    tz: 'America/Chicago',
    schemaVersion: 1,
    units: { weight: 'lb', temperature: 'f', fluid: 'fl_oz', distance: 'mi' },
    ...overrides,
  });
}
