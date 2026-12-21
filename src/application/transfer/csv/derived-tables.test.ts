// Spec 007 B5: T11 (AC11, `meal_items.csv` derived columns equal the spec 004/003 domain functions), reactions
// `link_status` and labels, and `daily_health.csv` derived columns (spec 006 T34, CSV part).
import { describe, expect, it } from 'vitest';
import golden from '../../../test/fixtures/export/v1-006.json';
import {
  effectiveFluidMl,
  fluidAutoMl,
  itemFluidMl,
  mealsCount,
  nutrientG,
} from '../../../domain/aggregates/daily-aggregates';
import { stageAt } from '../../../domain/diet/stage-at';
import { ExportEnvelopeV1Schema } from '../../../domain/schemas/export-envelope';
import { toCelsius, toKg } from '../../../domain/units/convert';
import { buildDailyHealth, buildMeal, buildMealItem } from '../../../test/factories';
import type { LabelResolver } from '../../ports/label-resolver';
import type { CsvFileDef, CsvSource } from './columns';
import { dailyHealthCsv } from './daily-health';
import { CSV_BOM, encodeCsvFile } from './encode';
import { mealItemsCsv } from './meal-items';
import { reactionsCsv } from './reactions';

const labels: LabelResolver = { label: (vocabulary, value) => `${vocabulary}:${value}` };
const ctx = { labels };

function must<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('missing fixture row');
  return value;
}

function source(): CsvSource {
  return {
    tables: ExportEnvelopeV1Schema.parse(structuredClone(golden)).tables,
    now: new Date('2026-10-25T02:00:00.000Z'),
    tz: 'America/Chicago',
  };
}

/** Minimal RFC 4180 reader for assertions. */
function records(def: CsvFileDef<never>, src: CsvSource): Record<string, string>[] {
  const text = encodeCsvFile(def, src, ctx).slice(CSV_BOM.length);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && text[i + 1] === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i += 1;
    } else cell += ch;
  }
  const [header, ...body] = rows;
  return body.map((cells) => Object.fromEntries(cells.map((c, i) => [must(header)[i], c])));
}

const num = (value: string | undefined) => (value === undefined || value === '' ? undefined : Number(value));

describe('meal_items.csv (T11)', () => {
  it('has the AC11 header: meal columns repeated per item plus derived columns', () => {
    const header = encodeCsvFile(mealItemsCsv, { ...source(), tables: { ...source().tables, meals: [] } }, ctx);
    expect(header).toBe(
      `${CSV_BOM}meal_id,item_id,created_at_utc,updated_at_utc,eaten_at_utc,eaten_at_local,tz,local_date,meal_type,meal_type_label,food_id,food_name,brand,preparation,preparation_label,preparation_other,quantity,unit,unit_label,percent_eaten,protein_g,fiber_g,is_fluid,ml_per_unit,fluid_ml,protein_g_eaten,fiber_g_eaten,stage_at_meal,stage_at_meal_label,meal_notes\r\n`,
    );
  });

  it('derived columns equal the domain functions; one row per item of live meals only', () => {
    const src = source();
    const foodId = must(src.tables.foods.find((f) => f.name === 'Milk')).id;
    src.tables.foods = src.tables.foods.map((f) =>
      f.id === foodId ? { ...f, proteinGPerUnit: 8, fiberGPerUnit: 0.5 } : f,
    );
    src.tables.meals.push(
      buildMeal({
        id: '1f000000-0000-4000-8000-000000000001',
        eatenAt: '2026-10-24T23:00:00.000Z',
        localDate: '2026-10-24',
        items: [
          buildMealItem({
            id: '1f000000-0000-4000-8000-000000000002',
            foodId,
            unit: 'cup',
            quantity: 2,
            isFluid: true,
            proteinG: 3,
          }),
        ],
      }),
      buildMeal({ id: '1f000000-0000-4000-8000-000000000003', deletedAt: '2026-10-24T23:30:00.000Z' }),
    );
    const rows = records(mealItemsCsv as CsvFileDef<never>, src);
    const liveItems = src.tables.meals
      .filter((m) => !m.deletedAt)
      .flatMap((m) => m.items.map((item) => ({ meal: m, item })));
    expect(rows.map((r) => r.item_id)).toEqual(liveItems.map(({ item }) => item.id));

    const foodsById = new Map(src.tables.foods.map((f) => [f.id, f]));
    for (const { meal, item } of liveItems) {
      const row = must(rows.find((r) => r.item_id === item.id));
      expect(row).toMatchObject({
        meal_id: meal.id,
        local_date: meal.localDate,
        tz: meal.tz,
        meal_type_label: `mealType:${meal.mealType}`,
      });
      expect(num(row.fluid_ml)).toBe(itemFluidMl(item).ml);
      const stage = stageAt(src.tables.dietStageEntries, meal.eatenAt)?.stageCode;
      expect(row.stage_at_meal).toBe(stage ?? '');
      expect(row.stage_at_meal_label).toBe(stage === undefined ? '' : `dietStage:${stage}`);
    }
    // Per-item eaten protein/fiber sum to the day's spec 004 totals.
    for (const nutrient of ['protein', 'fiber'] as const) {
      const column = nutrient === 'protein' ? 'protein_g_eaten' : 'fiber_g_eaten';
      const sum = rows
        .filter((r) => r.local_date === '2026-10-24')
        .reduce((total, r) => total + (num(r[column]) ?? 0), 0);
      expect(sum).toBeCloseTo(nutrientG(src.tables.meals, '2026-10-24', foodsById, nutrient), 10);
    }
    const milk = must(rows.find((r) => r.item_id === '0f000000-0000-4000-8000-000000000002'));
    expect(milk).toMatchObject({
      fluid_ml: String(itemFluidMl(must(liveItems[0]).item).ml),
      protein_g_eaten: '4',
      percent_eaten: '50',
    });
    expect(milk.eaten_at_local).toBe('2026-10-24 12:30');
    expect(must(rows.find((r) => r.item_id === '1f000000-0000-4000-8000-000000000002')).protein_g_eaten).toBe('3');
  });
});

describe('reactions.csv', () => {
  it('link_status, joined meal ids, labels, custom symptom names', () => {
    const rows = records(reactionsCsv as CsvFileDef<never>, source());
    expect(rows).toHaveLength(4);
    const linked = must(rows.find((r) => r.symptom_code === 'lower_gi.bloating'));
    expect(linked).toMatchObject({
      link_status: 'linked',
      not_food_related: 'false',
      meal_ids: '0f000000-0000-4000-8000-000000000005',
      symptom_code_label: 'symptom:lower_gi.bloating',
      symptom_group_label: 'symptomGroup:lower_gi',
    });
    expect(must(rows.find((r) => r.symptom_code === 'upper_gi.vomiting'))).toMatchObject({
      link_status: 'not_food_related',
      not_food_related: 'true',
      meal_ids: '',
    });
    expect(must(rows.find((r) => r.symptom_code?.startsWith('custom:'))).symptom_code_label).toBe('Gurgling');
  });

  it('excludes deleted reactions', () => {
    const src = source();
    src.tables.reactions = src.tables.reactions.map((r, i) =>
      i === 0 ? { ...r, deletedAt: '2026-10-25T00:00:00.000Z' } : r,
    );
    expect(records(reactionsCsv as CsvFileDef<never>, src)).toHaveLength(3);
  });
});

describe('daily_health.csv (spec 006 T34, CSV part)', () => {
  it('derived weight_kg, temperature_c, fluid_ml_auto/effective and meals_count match the domain functions', () => {
    const src = source();
    src.tables.dailyHealth.push(
      buildDailyHealth({ id: '2f000000-0000-4000-8000-000000000001', localDate: '2026-10-24', fluidMlOverride: 900 }),
    );
    const rows = records(dailyHealthCsv as CsvFileDef<never>, src);
    expect(rows.map((r) => r.local_date)).toEqual([
      '2026-10-20',
      '2026-10-21',
      '2026-10-22',
      '2026-10-23',
      '2026-10-24',
    ]);
    for (const row of src.tables.dailyHealth) {
      const csv = must(rows.find((r) => r.local_date === row.localDate));
      const auto = fluidAutoMl(src.tables.meals, row.localDate).ml;
      expect(num(csv.fluid_ml_auto)).toBe(auto);
      expect(num(csv.fluid_ml_effective)).toBe(effectiveFluidMl(auto, row));
      expect(num(csv.meals_count)).toBe(mealsCount(src.tables.meals, row.localDate));
      expect(num(csv.weight_kg)).toBe(row.weight === undefined ? undefined : toKg(row.weight.value, row.weight.unit));
      expect(num(csv.temperature_c)).toBe(
        row.temperature === undefined ? undefined : toCelsius(row.temperature.value, row.temperature.unit),
      );
    }
    const today = must(rows.find((r) => r.local_date === '2026-10-24'));
    expect(num(today.fluid_ml_auto)).toBeGreaterThan(0);
    expect(today).toMatchObject({ fluid_ml_override: '900', fluid_ml_effective: '900', meals_count: '1' });
    expect(must(rows.find((r) => r.local_date === '2026-10-22'))).toMatchObject({
      ostomy_emptyings: '5',
      ostomy_consistency: 'paste',
      ostomy_consistency_label: 'ostomyConsistency:paste',
      ostomy_volume_ml: '900',
      temperature_value: '99.1',
      temperature_unit: 'f',
    });
    expect(must(rows.find((r) => r.local_date === '2026-10-23'))).toMatchObject({
      sleep_quality: '3',
      sleep_quality_label: 'sleepQuality:3',
      bristol_type: '4',
      gas_passed: 'true',
    });
  });

  it('has the spec 006 header', () => {
    const empty = { ...source(), tables: { ...source().tables, dailyHealth: [] } };
    expect(encodeCsvFile(dailyHealthCsv, empty, ctx)).toBe(
      `${CSV_BOM}id,created_at_utc,updated_at_utc,local_date,overall,energy,pain,mood,appetite,sleep_hours,sleep_quality,sleep_quality_label,bm_count,bristol_type,gas_passed,ostomy_emptyings,ostomy_consistency,ostomy_consistency_label,ostomy_volume_ml,weight_value,weight_unit,weight_kg,temperature_value,temperature_unit,temperature_c,fluid_ml_auto,fluid_ml_override,fluid_ml_effective,meals_count,notes\r\n`,
    );
  });
});
