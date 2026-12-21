// Spec 007 T30 (AC31): custom-symptom natural-key match — reactions' `custom:<id>` and `settings.hiddenSymptomCodes`
// rewritten to the local id; the incoming duplicate is not inserted.
import { describe, expect, it } from 'vitest';
import minimal from '../../test/fixtures/export/v1-minimal.json';
import { buildCustomSymptom, buildReaction, buildSettings } from '../../test/factories';
import { ExportEnvelopeV1Schema } from '../schemas/export-envelope';
import { applyPlan, planMerge } from './plan';
import {
  matchCustomSymptoms,
  remapHiddenSymptoms,
  remapReactionSymptom,
  remapSymptomCode,
} from './remap-custom-symptoms';

const NOW = '2026-11-03T12:00:00.000Z';
const LOCAL_ID = '4a000000-0000-4000-8000-000000000001';
const INCOMING_ID = '4a000000-0000-4000-8000-000000000002';
const local = buildCustomSymptom({ id: LOCAL_ID });
const incoming = buildCustomSymptom({ id: INCOMING_ID, name: 'gurgling' });
const idMap = new Map([[INCOMING_ID, LOCAL_ID]]);

describe('matchCustomSymptoms', () => {
  it('matches a live local symptom by (nameKey, group) when the id is new', () => {
    expect([...matchCustomSymptoms([incoming], [local])]).toEqual([[INCOMING_ID, LOCAL_ID]]);
  });

  it('does not match another group, a local tombstone, or an id match', () => {
    expect(matchCustomSymptoms([{ ...incoming, group: 'systemic' }], [local]).size).toBe(0);
    expect(matchCustomSymptoms([incoming], [{ ...local, deletedAt: NOW }]).size).toBe(0);
    expect(matchCustomSymptoms([{ ...incoming, id: LOCAL_ID }], [local]).size).toBe(0);
  });
});

describe('remaps', () => {
  it('rewrites custom codes only', () => {
    expect(remapSymptomCode(`custom:${INCOMING_ID}`, idMap)).toBe(`custom:${LOCAL_ID}`);
    expect(remapSymptomCode('lower_gi.bloating', idMap)).toBe('lower_gi.bloating');
    expect(remapSymptomCode(`custom:${LOCAL_ID}`, idMap)).toBe(`custom:${LOCAL_ID}`);
  });

  it('reactions get the local code and updatedAt = now; others are untouched', () => {
    const reaction = buildReaction({ symptomCode: `custom:${INCOMING_ID}` });
    expect(remapReactionSymptom(reaction, idMap, NOW)).toMatchObject({
      symptomCode: `custom:${LOCAL_ID}`,
      updatedAt: NOW,
    });
    const builtIn = buildReaction();
    expect(remapReactionSymptom(builtIn, idMap, NOW)).toBe(builtIn);
  });

  it('hidden codes are rewritten and de-duplicated', () => {
    const settings = buildSettings({
      hiddenSymptomCodes: ['lower_gi.urgency', `custom:${INCOMING_ID}`, `custom:${LOCAL_ID}`],
    });
    expect(remapHiddenSymptoms(settings, idMap, NOW)).toMatchObject({
      hiddenSymptomCodes: ['lower_gi.urgency', `custom:${LOCAL_ID}`],
      updatedAt: NOW,
    });
    const plain = buildSettings({ hiddenSymptomCodes: ['lower_gi.urgency'] });
    expect(remapHiddenSymptoms(plain, idMap, NOW)).toBe(plain);
  });
});

describe('planMerge with a natural-key custom symptom match (T30)', () => {
  it('skips the duplicate and rewrites incoming reactions and hidden codes', () => {
    const env = ExportEnvelopeV1Schema.parse(structuredClone(minimal));
    env.tables.customSymptoms = [incoming];
    env.tables.reactions = [buildReaction({ symptomCode: `custom:${INCOMING_ID}` })];
    env.tables.settings = [
      buildSettings({ updatedAt: '2026-10-30T00:00:00.000Z', hiddenSymptomCodes: [`custom:${INCOMING_ID}`] }),
    ];
    const localTables = { ...ExportEnvelopeV1Schema.parse(structuredClone(minimal)).tables, customSymptoms: [local] };

    const plan = planMerge(env, localTables, NOW);
    expect(plan.writes.customSymptoms).toEqual([]);
    expect(plan.writes.reactions[0]?.symptomCode).toBe(`custom:${LOCAL_ID}`);
    expect(plan.writes.settings[0]?.hiddenSymptomCodes).toEqual([`custom:${LOCAL_ID}`]);

    const again = planMerge(env, applyPlan(localTables, plan), '2026-11-04T00:00:00.000Z');
    expect(again.isNoop).toBe(true);
  });
});
