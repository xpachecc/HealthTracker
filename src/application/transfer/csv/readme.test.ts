// Spec 007 T12 (AC12): README content — export date/time and app version, patient summary, care team, file list,
// derived-column notes and the fixed disclaimer.
import { describe, expect, it } from 'vitest';
import golden from '../../../test/fixtures/export/v1-006.json';
import { ExportEnvelopeV1Schema } from '../../../domain/schemas/export-envelope';
import type { LabelResolver } from '../../ports/label-resolver';
import { CSV_FILE_DESCRIPTIONS, README_DISCLAIMER, buildReadme } from './readme';

const labels: LabelResolver = { label: (vocabulary, value) => `${vocabulary}:${value}` };

function input() {
  const tables = ExportEnvelopeV1Schema.parse(structuredClone(golden)).tables;
  return { tables, exportedAt: '2026-10-25T02:00:00.000Z', exportedTz: 'America/Chicago', appVersion: '1.2.3', labels };
}

describe('buildReadme (T12)', () => {
  it('states the export date/time in the device zone and the app version', () => {
    const text = buildReadme(input());
    expect(text).toContain('Exported: 2026-10-24 21:00 (America/Chicago)');
    expect(text).toContain('App version: 1.2.3');
  });

  it('includes the fixed disclaimer verbatim', () => {
    expect(README_DISCLAIMER).toBe(
      'This is a personal journal, not a medical record. Patterns are observations, not medical advice.',
    );
    expect(buildReadme(input())).toContain(README_DISCLAIMER);
  });

  it('summarizes the patient: procedure, surgery and discharge dates, ostomy and current diet stage', () => {
    const data = input();
    const [profile] = data.tables.profile;
    if (profile === undefined) throw new Error('fixture profile missing');
    data.tables.profile = [
      {
        ...profile,
        procedureType: 'lar',
        surgeryDate: '2026-10-01',
        dischargeDate: '2026-10-06',
        ostomy: 'ileostomy',
        ostomyTemporary: true,
        plannedReversalDate: '2027-01-15',
        careTeam: [
          { id: '3f000000-0000-4000-8000-000000000001', name: 'Dr. Example', role: 'surgeon', phone: '555 0100' },
          { id: '3f000000-0000-4000-8000-000000000002', name: 'Sam', role: 'Stoma nurse', phone: '555 0101' },
        ],
      },
    ];
    const text = buildReadme(data);
    expect(text).toContain('  Procedure: procedure:lar\r\n');
    expect(text).toContain('  Surgery date: 2026-10-01\r\n');
    expect(text).toContain('  Hospital discharge date: 2026-10-06\r\n');
    expect(text).toContain('  Ostomy: ostomy:ileostomy (temporary, reversal planned 2027-01-15)\r\n');
    expect(text).toContain('  Current diet stage: dietStage:full_liquid\r\n');
    expect(text).toContain('  Dr. Example — careTeamRole:surgeon — 555 0100\r\n');
    expect(text).toContain('  Sam — careTeamRole:Stoma nurse — 555 0101\r\n');
  });

  it('says "Not set" for missing details and "None listed" for an empty care team', () => {
    const data = input();
    data.tables.dietStageEntries = [];
    const text = buildReadme(data);
    expect(text).toContain('  Procedure: Not set\r\n');
    expect(text).toContain('  Current diet stage: Not set\r\n');
    expect(text).toContain('Care team\r\n  None listed\r\n');
    const noProfile = buildReadme({ ...data, tables: { ...data.tables, profile: [] } });
    expect(noProfile).toContain('  Surgery date: Not set\r\n');
  });

  it('lists every file with a one-line description and explains each derived column', () => {
    const text = buildReadme(input());
    const files = CSV_FILE_DESCRIPTIONS.map(([file]) => file);
    expect(files).toEqual([
      'README.txt',
      'profile.csv',
      'care_team.csv',
      'settings.csv',
      'diet_stages.csv',
      'foods.csv',
      'meal_items.csv',
      'reactions.csv',
      'custom_symptoms.csv',
      'daily_health.csv',
      'exercise_sessions.csv',
      'goals.csv',
      'alerts.csv',
    ]);
    for (const file of files) expect(text).toMatch(new RegExp(`\\r\\n  ${file.replace('.', '\\.')}: \\S`));
    for (const column of [
      'fluid_ml',
      'protein_g_eaten',
      'fiber_g_eaten',
      'stage_at_meal',
      'link_status',
      'fluid_ml_auto',
      'fluid_ml_effective',
      'meals_count',
      'weight_kg',
      'temperature_c',
      'duration_days',
      'times_eaten',
      'is_builtin',
    ]) {
      expect(text).toContain(column);
    }
    expect(text.split('\r\n').every((line) => !line.includes('\n'))).toBe(true);
  });
});
