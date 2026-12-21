// Spec 006 T34 (JSON part; export impact): the golden v1 export `v1-006.json` — the 005 golden `v1-005.json` (kept
// unchanged) plus the 006 rows: a bowel row (with weight and a fever temperature), an ostomy row (temperature in °F),
// a row with `fluidMlOverride`, a notes-only row and a check-in red-flag Alert — round-trips through the current strict
// schemas unchanged. Golden files are kept forever (testing.md); never regenerate this one. CSV derived columns are
// built and tested in spec 007.
import { describe, expect, it } from 'vitest';
import golden from '../../test/fixtures/export/v1-006.json';
import golden005 from '../../test/fixtures/export/v1-005.json';
import { evaluateCheckInRedFlags } from '../../domain/alerts/red-flag-rules';
import { DAILY_HEALTH_MEASURE_KEYS } from '../../domain/schemas/daily-health';
import { ExportEnvelopeV1Schema } from '../../domain/schemas/export-envelope';

describe('golden export v1-006.json — spec 006 rows (T34)', () => {
  const parsed = ExportEnvelopeV1Schema.parse(golden);
  const { dailyHealth, alerts } = parsed.tables;

  it('parses with the current schemas and re-serializes deep-equal', () => {
    expect(JSON.parse(JSON.stringify(parsed))).toEqual(golden);
  });

  it('extends the 005 golden file: every other table and alert is unchanged', () => {
    const base = ExportEnvelopeV1Schema.parse(golden005);
    for (const table of Object.keys(base.tables) as (keyof typeof base.tables)[]) {
      if (table === 'dailyHealth' || table === 'alerts') continue;
      expect(parsed.tables[table]).toEqual(base.tables[table]);
    }
    expect(base.tables.dailyHealth).toEqual([]);
    expect(alerts.filter((alert) => alert.relatedType !== 'daily_health')).toEqual(base.tables.alerts);
  });

  it('contains a bowel row, an ostomy row, an override row and a notes-only row; units kept as entered', () => {
    expect(dailyHealth).toHaveLength(4);
    const byDate = Object.fromEntries(dailyHealth.map((row) => [row.localDate, row]));
    expect(byDate['2026-10-23']).toMatchObject({ bmCount: 2, bristolType: 4, gasPassed: true, sleepQuality: 3 });
    expect(byDate['2026-10-22']?.ostomyOutput).toEqual({ emptyings: 5, volumeMl: 900, consistency: 'paste' });
    expect(byDate['2026-10-22']?.temperature).toEqual({ value: 99.1, unit: 'f' });
    expect(byDate['2026-10-21']).toMatchObject({ fluidMlOverride: 1200, weight: { value: 150.4, unit: 'lb' } });
    const notesOnly = byDate['2026-10-20'];
    expect(DAILY_HEALTH_MEASURE_KEYS.filter((key) => notesOnly?.[key] !== undefined)).toEqual(['notes']);
  });

  it('contains a check-in red-flag Alert that the current rules reproduce for its row', () => {
    const [alert] = alerts.filter((a) => a.relatedType === 'daily_health');
    expect(alert).toMatchObject({
      kind: 'red_flag',
      source: 'static',
      ruleId: 'redflag.fever',
      messageKey: 'redflag.fever.temperature',
      messageParams: { value: '38.3', unit: 'c' },
      dedupKey: 'redflag.fever:2026-10-23',
      message: 'Noted: temperature 38.3 °C. Consider mentioning it to your care team.',
    });
    const hits = evaluateCheckInRedFlags({
      rows: dailyHealth,
      date: '2026-10-23',
      today: '2026-10-23',
      modules: { bowel: true, ostomy: false },
    });
    expect(hits.map((hit) => [hit.dedupKey, hit.relatedId])).toEqual([[alert?.dedupKey, alert?.relatedId]]);
  });
});
