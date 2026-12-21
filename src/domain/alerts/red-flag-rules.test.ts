import { describe, expect, it } from 'vitest';
// eslint-disable-next-line import/no-restricted-paths -- the stored symptom names must equal the chip labels; test-only import.
import { reactionStrings } from '../../features/reactions/strings';
import { buildNotFoodRelatedReaction } from '../../test/factories/reaction';
import type { Reaction, ReactionInput } from '../schemas/reaction';
import {
  RED_FLAG_RULE_IDS,
  SEVERE_PAIN_SYMPTOM_NAMES,
  evaluateReactionRedFlags,
  findRehomeHit,
  isRecentForRedFlags,
  localDateOfRedFlagKey,
  redFlagDedupKey,
  sortRedFlagHits,
  type ReactionRedFlagContext,
} from './red-flag-rules';
import { RED_FLAG_RECENT_HOURS, RED_FLAG_THRESHOLDS } from './red-flag-thresholds';

const NOW = new Date('2026-10-24T19:00:00.000Z');
const id = (i: number) => `30000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
const CUSTOM_ID = '6f5e4d3c-2b1a-4098-8776-655443322110';

/** A not-food-related reaction (link state is irrelevant to red flags) at `observedAt`. */
function reaction(i: number, input: Partial<ReactionInput>): Reaction {
  return buildNotFoodRelatedReaction({ id: id(i), observedAt: '2026-10-24T18:55:00.000Z', ...input });
}
const vomit = (i: number, observedAt: string, extra: Partial<ReactionInput> = {}) =>
  reaction(i, { symptomCode: 'upper_gi.vomiting', symptomGroup: 'upper_gi', observedAt, ...extra });

function evaluate(saved: Reaction[], extra: Partial<ReactionRedFlagContext> = {}) {
  return evaluateReactionRedFlags({ saved, recentVomiting: [], now: NOW, ...extra });
}

describe('thresholds (one constants module, D17)', () => {
  it('final v1 defaults', () => {
    expect(RED_FLAG_THRESHOLDS).toEqual({
      severePain: 8,
      feverC: 38.0,
      feverF: 100.4,
      vomitingCount: 3,
      vomitingWindowHours: 24,
      noBmGasDays: 3,
      noOutputGasDaysOstomy: 1,
    });
    expect(RED_FLAG_RECENT_HOURS).toBe(48);
  });
});

describe('redflag.fever (AC23) — T23 unit part', () => {
  it('Fever symptom at any severity → hit with the alert fields', () => {
    const fever = reaction(1, { symptomCode: 'systemic.fever', symptomGroup: 'systemic', severity: 0 });
    expect(evaluate([fever])).toEqual([
      {
        ruleId: 'redflag.fever',
        messageKey: 'redflag.fever.symptom',
        params: {},
        relatedType: 'reaction',
        relatedId: id(1),
        localDate: '2026-10-24',
        dedupKey: 'redflag.fever:2026-10-24',
      },
    ]);
  });

  it('other systemic symptoms do not fire', () => {
    expect(
      evaluate([reaction(1, { symptomCode: 'systemic.dizziness', symptomGroup: 'systemic', severity: 10 })]),
    ).toEqual([]);
  });
});

describe('redflag.vomiting_repeated (AC24) — T24', () => {
  const t = '2026-10-24T18:55:00.000Z';

  it('Σ 2 does not fire; Σ 3 fires with {count}', () => {
    const earlier = vomit(1, '2026-10-24T10:00:00.000Z');
    expect(evaluate([vomit(2, t)], { recentVomiting: [earlier] })).toEqual([]);
    const hits = evaluate([vomit(3, t)], { recentVomiting: [earlier, vomit(2, '2026-10-24T12:00:00.000Z')] });
    expect(hits).toEqual([
      {
        ruleId: 'redflag.vomiting_repeated',
        messageKey: 'redflag.vomiting_repeated',
        params: { count: '3' },
        relatedType: 'reaction',
        relatedId: id(3),
        localDate: '2026-10-24',
        dedupKey: 'redflag.vomiting_repeated:2026-10-24',
      },
    ]);
  });

  it('a missing vomitCount counts as 1; a count of 3 alone fires', () => {
    expect(evaluate([vomit(1, t)])).toEqual([]);
    expect(evaluate([vomit(1, t, { vomitCount: 2 })])).toEqual([]);
    expect(evaluate([vomit(1, t, { vomitCount: 3 })])[0]?.params).toEqual({ count: '3' });
    expect(evaluate([vomit(1, t, { vomitCount: 2 })], { recentVomiting: [vomit(2, t)] })[0]?.params).toEqual({
      count: '3',
    });
  });

  it('24 h window is (t − 24 h, t]: exactly 24 h before is excluded, 1 ms later included', () => {
    const at24h = vomit(1, '2026-10-23T18:55:00.000Z', { vomitCount: 2 });
    const inside = vomit(2, '2026-10-23T18:55:00.001Z', { vomitCount: 2 });
    expect(evaluate([vomit(3, t)], { recentVomiting: [at24h] })).toEqual([]);
    expect(evaluate([vomit(3, t)], { recentVomiting: [inside] })[0]?.params).toEqual({ count: '3' });
  });

  it('reactions after the saved one are not counted', () => {
    expect(
      evaluate([vomit(1, t)], { recentVomiting: [vomit(2, '2026-10-24T18:55:00.001Z', { vomitCount: 5 })] }),
    ).toEqual([]);
  });

  it('deleted reactions and non-vomiting reactions are excluded', () => {
    const deleted = vomit(1, '2026-10-24T12:00:00.000Z', { vomitCount: 5, deletedAt: '2026-10-24T13:00:00.000Z' });
    const nausea = reaction(2, { symptomCode: 'upper_gi.nausea', symptomGroup: 'upper_gi', observedAt: t });
    expect(evaluate([vomit(3, t)], { recentVomiting: [deleted, nausea, nausea] })).toEqual([]);
  });

  it('the saved row replaces its stored copy (edit) instead of counting twice', () => {
    const stored = vomit(1, t, { vomitCount: 2 });
    const edited = vomit(1, t, { vomitCount: 1 });
    expect(evaluate([edited], { recentVomiting: [stored] })).toEqual([]);
  });

  it('is evaluated only when the saved entry has a vomiting member', () => {
    const recent = [vomit(1, '2026-10-24T12:00:00.000Z', { vomitCount: 5 })];
    expect(
      evaluate([reaction(2, { symptomCode: 'upper_gi.nausea', symptomGroup: 'upper_gi' })], { recentVomiting: recent }),
    ).toEqual([]);
  });

  it('DST: the window uses instants (25-hour local day still counts only 24 h)', () => {
    // 2026-11-01 America/Chicago is 25 h long. 00:30 CDT (05:30Z) is 24 h 45 min before 00:15 CST Nov 2 (06:15Z).
    const saved = vomit(2, '2026-11-02T06:15:00.000Z', { localDate: '2026-11-02' });
    const old = vomit(1, '2026-11-01T05:30:00.000Z', { vomitCount: 2, localDate: '2026-11-01' });
    expect(
      evaluateReactionRedFlags({ saved: [saved], recentVomiting: [old], now: new Date('2026-11-02T06:20:00.000Z') }),
    ).toEqual([]);
  });
});

describe('redflag.severe_pain (AC25) — T25', () => {
  const pain = (i: number, code: string, severity: number) =>
    reaction(i, { symptomCode: code, symptomGroup: 'pain_site', severity });

  it('7 does not fire; 8 fires with {symptom, severity}', () => {
    expect(evaluate([pain(1, 'pain_site.abdominal_pain', 7)])).toEqual([]);
    expect(evaluate([pain(1, 'pain_site.abdominal_pain', 8)])).toEqual([
      {
        ruleId: 'redflag.severe_pain',
        messageKey: 'redflag.severe_pain',
        params: { symptom: 'belly pain', severity: '8' },
        relatedType: 'reaction',
        relatedId: id(1),
        localDate: '2026-10-24',
        dedupKey: 'redflag.severe_pain:2026-10-24',
      },
    ]);
    expect(evaluate([pain(1, 'pain_site.incision_pain', 10)])[0]?.params).toEqual({
      symptom: 'incision pain',
      severity: '10',
    });
  });

  it("a custom pain_site symptom fires with the user's exact name (not lower-cased)", () => {
    const custom = pain(1, `custom:${CUSTOM_ID}`, 9);
    expect(evaluate([custom], { customSymptoms: [{ id: CUSTOM_ID, name: 'Stoma pain' }] })[0]?.params).toEqual({
      symptom: 'Stoma pain',
      severity: '9',
    });
    expect(() => evaluate([custom])).toThrow(RangeError);
  });

  it('custom symptoms in other groups and non-pain symptoms at 10 do not fire', () => {
    const customGi = reaction(1, { symptomCode: `custom:${CUSTOM_ID}`, symptomGroup: 'lower_gi', severity: 10 });
    expect(evaluate([customGi])).toEqual([]);
    expect(
      evaluate([reaction(2, { symptomCode: 'lower_gi.cramping', symptomGroup: 'lower_gi', severity: 10 })]),
    ).toEqual([]);
  });

  it('Bleeding is excluded from the pain rule (it has its own)', () => {
    expect(evaluate([pain(1, 'pain_site.bleeding', 10)]).map((h) => h.ruleId)).toEqual(['redflag.bleeding']);
  });

  it('several qualifying members → one hit for the highest severity', () => {
    const hits = evaluate([pain(1, 'pain_site.abdominal_pain', 8), pain(2, 'pain_site.incision_pain', 9)]);
    expect(hits.map((h) => [h.relatedId, h.params])).toEqual([[id(2), { symptom: 'incision pain', severity: '9' }]]);
  });

  it('message names are the chip labels in lower case (user decision 2026-10-26)', () => {
    for (const [code, name] of Object.entries(SEVERE_PAIN_SYMPTOM_NAMES)) {
      expect(reactionStrings.symptom[code as keyof typeof reactionStrings.symptom].toLowerCase()).toBe(name);
    }
    expect(Object.keys(SEVERE_PAIN_SYMPTOM_NAMES)).toEqual(['pain_site.abdominal_pain', 'pain_site.incision_pain']);
  });
});

describe('redflag.bleeding (AC26) — T26', () => {
  it('Bleeding at any severity fires', () => {
    for (const severity of [0, 3, 10]) {
      expect(
        evaluate([reaction(1, { symptomCode: 'pain_site.bleeding', symptomGroup: 'pain_site', severity })]),
      ).toEqual([
        {
          ruleId: 'redflag.bleeding',
          messageKey: 'redflag.bleeding',
          params: {},
          relatedType: 'reaction',
          relatedId: id(1),
          localDate: '2026-10-24',
          dedupKey: 'redflag.bleeding:2026-10-24',
        },
      ]);
    }
  });
});

describe('recency guard (AC31) — T31', () => {
  const bleeding = (observedAt: string) =>
    reaction(1, { symptomCode: 'pain_site.bleeding', symptomGroup: 'pain_site', observedAt, localDate: '2026-10-22' });

  it('exactly 48 h before now is evaluated; 1 ms earlier is not', () => {
    expect(evaluate([bleeding('2026-10-22T19:00:00.000Z')])).toHaveLength(1);
    expect(evaluate([bleeding('2026-10-22T18:59:59.999Z')])).toEqual([]);
    expect(isRecentForRedFlags('2026-10-22T19:00:00.000Z', NOW)).toBe(true);
    expect(isRecentForRedFlags('2026-10-22T18:59:59.999Z', NOW)).toBe(false);
  });

  it('a backfilled vomiting entry never fires, whatever the count', () => {
    expect(evaluate([vomit(1, '2026-10-20T10:00:00.000Z', { vomitCount: 10, localDate: '2026-10-20' })])).toEqual([]);
  });
});

describe('several rules at once (AC32) — rule order for T32', () => {
  it('one hit per rule in order bleeding → severe pain → fever → vomiting', () => {
    const saved = [
      vomit(1, '2026-10-24T18:55:00.000Z', { vomitCount: 3 }),
      reaction(2, { symptomCode: 'systemic.fever', symptomGroup: 'systemic' }),
      reaction(3, { symptomCode: 'pain_site.abdominal_pain', symptomGroup: 'pain_site', severity: 9 }),
      reaction(4, { symptomCode: 'pain_site.bleeding', symptomGroup: 'pain_site' }),
    ];
    expect(evaluate(saved).map((h) => h.ruleId)).toEqual([
      'redflag.bleeding',
      'redflag.severe_pain',
      'redflag.fever',
      'redflag.vomiting_repeated',
    ]);
  });

  it('helpers: rule-id order, dedup key, sort', () => {
    expect([...RED_FLAG_RULE_IDS]).toEqual([
      'redflag.bleeding',
      'redflag.severe_pain',
      'redflag.fever',
      'redflag.vomiting_repeated',
      'redflag.no_bm_gas',
    ]);
    expect(redFlagDedupKey('redflag.no_bm_gas', '2026-10-24')).toBe('redflag.no_bm_gas:2026-10-24');
    expect(
      sortRedFlagHits([{ ruleId: 'redflag.no_bm_gas' }, { ruleId: 'redflag.fever' }, { ruleId: 'redflag.bleeding' }]),
    ).toEqual([{ ruleId: 'redflag.bleeding' }, { ruleId: 'redflag.fever' }, { ruleId: 'redflag.no_bm_gas' }]);
  });

  it('deleted saved members are ignored', () => {
    const deleted = reaction(1, {
      symptomCode: 'pain_site.bleeding',
      symptomGroup: 'pain_site',
      deletedAt: '2026-10-24T18:56:00.000Z',
    });
    expect(evaluate([deleted])).toEqual([]);
  });
});

describe('re-homing helpers (B6, user decision 2026-10-26)', () => {
  it('localDateOfRedFlagKey reads the day of a red-flag dedup key only', () => {
    expect(localDateOfRedFlagKey('redflag.fever:2026-10-24')).toBe('2026-10-24');
    expect(localDateOfRedFlagKey('redflag.no_bm_gas:2026-10-24')).toBe('2026-10-24');
    expect(localDateOfRedFlagKey('stage:abc:stage.npo_any_intake')).toBeUndefined();
  });

  it('findRehomeHit returns the first candidate carrying the same dedupKey, else undefined', () => {
    const fever = (n: number) => evaluate([reaction(n, { symptomCode: 'systemic.fever', symptomGroup: 'systemic' })]);
    const tired = evaluate([reaction(3, { symptomCode: 'systemic.fatigue', symptomGroup: 'systemic' })]);
    const candidates = [
      { entryId: id(3), hits: tired },
      { entryId: id(4), hits: fever(4) },
      { entryId: id(5), hits: fever(5) },
    ];
    expect(findRehomeHit('redflag.fever:2026-10-24', candidates)?.relatedId).toBe(id(4));
    expect(findRehomeHit('redflag.fever:2026-10-23', candidates)).toBeUndefined();
    expect(findRehomeHit('redflag.fever:2026-10-24', [])).toBeUndefined();
  });
});
