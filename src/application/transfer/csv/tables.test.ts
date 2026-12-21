// Spec 007 B4 (AC7, AC9): exact headers per file even with empty tables; derived `duration_days` and `times_eaten`;
// settings rows never contain AI fields; v2 files are header-only.
import { describe, expect, it } from 'vitest';
import golden from '../../../test/fixtures/export/v1-006.json';
import minimal from '../../../test/fixtures/export/v1-minimal.json';
import { foodEvidence } from '../../../domain/correlation/exposures';
import { ExportEnvelopeV1Schema } from '../../../domain/schemas/export-envelope';
import type { LabelResolver } from '../../ports/label-resolver';
import { buildDietStageEntry, buildMeal, buildMealItem } from '../../../test/factories';
import { alertsCsv } from './alerts';
import { careTeamCsv } from './care-team';
import type { CsvFileDef, CsvSource } from './columns';
import { customSymptomsCsv } from './custom-symptoms';
import { dietStagesCsv } from './diet-stages';
import { CSV_BOM, encodeCsvFile } from './encode';
import { EXERCISE_SESSION_CSV_COLUMNS, exerciseSessionsCsv } from './exercise-sessions';
import { foodsCsv } from './foods';
import { GOAL_CSV_COLUMNS, goalsCsv } from './goals';
import { profileCsv } from './profile';
import { settingsCsv } from './settings';

/** Echoes vocabulary and code, so tests prove each `_label` column asks the right vocabulary. */
const labels: LabelResolver = { label: (vocabulary, value) => `${vocabulary}:${value}` };
const ctx = { labels };
const NOW = new Date('2026-10-24T20:00:00.000Z');
const source = (file: unknown = golden): CsvSource => ({
  tables: ExportEnvelopeV1Schema.parse(structuredClone(file)).tables,
  now: NOW,
  tz: 'America/Chicago',
});
const base = 'id,created_at_utc,updated_at_utc';

function must<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('missing fixture row');
  return value;
}

const HEADERS: [CsvFileDef<never>, string][] = [
  [
    profileCsv as CsvFileDef<never>,
    `${base},procedure_type,procedure_type_label,procedure_other,surgery_date,discharge_date,ostomy,ostomy_label,ostomy_temporary,planned_reversal_date,allergies,intolerances,preferences`,
  ],
  [careTeamCsv as CsvFileDef<never>, 'id,name,role,phone'],
  [settingsCsv as CsvFileDef<never>, 'key,value'],
  [
    dietStagesCsv as CsvFileDef<never>,
    `${base},stage_code,stage_code_label,stage_order,started_at_utc,started_at_local,ended_at_utc,ended_at_local,tz,direction,duration_days,notes`,
  ],
  [
    foodsCsv as CsvFileDef<never>,
    `${base},name,brand,category,category_label,tags,default_unit,default_quantity,default_preparation,is_fluid_default,ml_per_unit,earliest_stage,earliest_stage_label,protein_g_per_unit,fiber_g_per_unit,tolerance,tolerance_label,tolerance_updated_at_utc,is_favorite,hidden,times_eaten,is_builtin`,
  ],
  [customSymptomsCsv as CsvFileDef<never>, `${base},name,group,group_label,hidden`],
  [
    alertsCsv as CsvFileDef<never>,
    `${base},kind,kind_label,source,status,read_at_utc,message,rule_id,stage_code,stage_code_label,related_type,related_id,related_parent_id,supersedes_id`,
  ],
  [exerciseSessionsCsv, EXERCISE_SESSION_CSV_COLUMNS.join(',')],
  [goalsCsv, GOAL_CSV_COLUMNS.join(',')],
];

/** Minimal RFC 4180 reader for assertions (quoted fields, doubled quotes, CRLF). */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const body = text.slice(CSV_BOM.length);
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (quoted) {
      if (ch === '"' && body[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && body[i + 1] === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i += 1;
    } else cell += ch;
  }
  return rows;
}
const lines = (text: string) => parseCsv(text).map((row) => row.join(','));
const records = (def: CsvFileDef<never>, src: CsvSource) => {
  const [header, ...rows] = parseCsv(encodeCsvFile(def, src, ctx));
  const names = header ?? [];
  return rows.map((row) => Object.fromEntries(row.map((cell, i) => [names[i], cell])));
};

describe('B4 CSV maps', () => {
  it.each(HEADERS.map(([def, header]) => [def.file, def, header] as const))(
    '%s has the exact header, also when its table is empty',
    (_file, def, header) => {
      const empty = source({ ...minimal, tables: { ...minimal.tables, settings: [] } });
      expect(encodeCsvFile(def, empty, ctx)).toBe(`${CSV_BOM}${header}\r\n`);
      expect(lines(encodeCsvFile(def, source(), ctx))[0]).toBe(header);
    },
  );

  it('profile and care team rows carry codes, labels and joined lists', () => {
    const [profile] = records(profileCsv as CsvFileDef<never>, source());
    expect(profile).toMatchObject({ id: 'patient-profile', intolerances: 'lactose', allergies: '' });
    const src = source();
    src.tables.profile[0] = {
      ...must(src.tables.profile[0]),
      procedureType: 'lar',
      ostomy: 'ileostomy',
      careTeam: [
        { id: '7a000000-0000-4000-8000-000000000001', name: 'Dr. Example', role: 'surgeon', phone: '555 0100' },
      ],
    };
    expect(records(profileCsv as CsvFileDef<never>, src)[0]).toMatchObject({
      procedure_type: 'lar',
      procedure_type_label: 'procedure:lar',
      ostomy: 'ileostomy',
      ostomy_label: 'ostomy:ileostomy',
    });
    expect(records(careTeamCsv as CsvFileDef<never>, src)).toEqual([
      { id: '7a000000-0000-4000-8000-000000000001', name: 'Dr. Example', role: 'surgeon', phone: '555 0100' },
    ]);
  });

  it('settings: units, window, module overrides and hidden symptoms only — no AI fields', () => {
    const src = source();
    src.tables.settings[0] = {
      ...must(src.tables.settings[0]),
      modules: { ostomy: true, exercise: false },
      ai: { enabled: true, sendConstraints: true, consentAcceptedAt: '2026-10-01T00:00:00.000Z', consentVersion: 1 },
    };
    const rows = records(settingsCsv as CsvFileDef<never>, src);
    expect(rows.map((r) => r.key)).toEqual([
      'units.weight',
      'units.temperature',
      'units.fluid',
      'units.distance',
      'reaction_window_minutes',
      'modules.ostomy',
      'modules.exercise',
      'hidden_symptom_codes',
    ]);
    expect(rows.find((r) => r.key === 'modules.exercise')?.value).toBe('false');
    expect(rows.find((r) => r.key === 'hidden_symptom_codes')?.value).toBe('lower_gi.urgency');
    const text = encodeCsvFile(settingsCsv, src, ctx).toLowerCase();
    for (const banned of ['ai', 'consent', 'key', 'anthropic', 'secret']) {
      expect(rows.some((r) => r.key?.toLowerCase().split(/[._]/).includes(banned))).toBe(false);
    }
    expect(text).not.toContain('anthropic');
  });

  it('diet stages: derived duration_days in the device zone (open entry up to now), label and order', () => {
    const src = source();
    src.tables.dietStageEntries = [
      buildDietStageEntry({
        id: '8a000000-0000-4000-8000-000000000001',
        stageCode: 'clear_liquid',
        startedAt: '2026-10-10T05:00:00.000Z',
        endedAt: '2026-10-15T05:00:00.000Z',
        direction: 'start',
      }),
      buildDietStageEntry({
        id: '8a000000-0000-4000-8000-000000000002',
        stageCode: 'full_liquid',
        startedAt: '2026-10-15T05:00:00.000Z',
        direction: 'advance',
      }),
      buildDietStageEntry({
        id: '8a000000-0000-4000-8000-000000000003',
        stageCode: 'npo',
        startedAt: '2026-10-01T05:00:00.000Z',
        endedAt: '2026-10-10T05:00:00.000Z',
        direction: 'start',
        deletedAt: '2026-10-11T00:00:00.000Z',
      }),
    ];
    expect(records(dietStagesCsv as CsvFileDef<never>, src)).toMatchObject([
      {
        stage_code: 'clear_liquid',
        stage_code_label: 'dietStage:clear_liquid',
        stage_order: '2',
        started_at_local: '2026-10-10 00:00',
        duration_days: '5',
      },
      { stage_code: 'full_liquid', stage_order: '3', ended_at_utc: '', ended_at_local: '', duration_days: '9' },
    ]);
  });

  it('foods: times_eaten equals the spec 004 exposure count; is_builtin and hidden derived; deleted foods excluded', () => {
    const src = source();
    const [food] = src.tables.foods;
    const foodId = must(food).id;
    src.tables.meals = [
      buildMeal({ id: '9a000000-0000-4000-8000-000000000001', items: [buildMealItem({ foodId })] }),
      buildMeal({ id: '9a000000-0000-4000-8000-000000000002', items: [buildMealItem({ foodId, percentEaten: 0 })] }),
      buildMeal({
        id: '9a000000-0000-4000-8000-000000000003',
        items: [buildMealItem({ foodId })],
        deletedAt: '2026-10-24T19:00:00.000Z',
      }),
      buildMeal({
        id: '9a000000-0000-4000-8000-000000000004',
        items: [
          buildMealItem({ id: '9b000000-0000-4000-8000-000000000001', foodId }),
          buildMealItem({ id: '9b000000-0000-4000-8000-000000000002', foodId }),
        ],
      }),
    ];
    src.tables.foods.push({ ...must(food), id: '9c000000-0000-4000-8000-000000000001', deletedAt: NOW.toISOString() });
    const rows = records(foodsCsv as CsvFileDef<never>, src);
    expect(rows).toHaveLength(5);
    const row = rows.find((r) => r.id === foodId);
    expect(row?.times_eaten).toBe(String(foodEvidence(foodId, src.tables.meals, [], []).n));
    expect(row?.times_eaten).toBe('2');
    expect(rows.filter((r) => r.is_builtin === 'true').length).toBe(
      src.tables.foods.filter((f) => f.seedKey && !f.deletedAt).length,
    );
    expect(rows.every((r) => r.hidden === 'true' || r.hidden === 'false')).toBe(true);
  });

  it('custom symptoms: hidden when listed in settings.hiddenSymptomCodes', () => {
    const src = source();
    const [symptom] = src.tables.customSymptoms;
    expect(records(customSymptomsCsv as CsvFileDef<never>, src)[0]).toMatchObject({
      name: 'Gurgling',
      group: 'lower_gi',
      group_label: 'symptomGroup:lower_gi',
      hidden: 'false',
    });
    must(src.tables.settings[0]).hiddenSymptomCodes.push(`custom:${must(symptom).id}`);
    expect(records(customSymptomsCsv as CsvFileDef<never>, src)[0]?.hidden).toBe('true');
  });

  it('alerts: kind label, stage label, related ids', () => {
    const rows = records(alertsCsv as CsvFileDef<never>, source());
    expect(rows).toHaveLength(4);
    expect(rows.find((r) => r.kind === 'red_flag')).toMatchObject({
      kind_label: 'alertKind:red_flag',
      source: 'static',
    });
    expect(rows.find((r) => r.rule_id === 'stage.earliest_after_current')?.stage_code_label).toMatch(/^dietStage:/);
  });
});
