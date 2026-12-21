// Spec 004 T17 (AC16, AC19, AC20, AC21, AC24): the stage-check rule table.
import { describe, expect, it } from 'vitest';
// eslint-disable-next-line import/no-restricted-paths -- the stored stage names must equal the UX short names; test-only import.
import { dietStageStrings } from '../../features/diet-stages/strings';
import { stageAt } from '../diet/stage-at';
import { STAGE_CODES, stageOrder, type StageCode } from '../reference/diet-stages';
import { PREPARATION_CODES } from '../reference/preparations';
import { buildDietStageEntry } from '../../test/factories/diet-stage-entry';
import { STAGE_MESSAGE_NAMES, effectiveEarliestStage, rulesStageCheck } from './stage-rules';

const food = (earliestStage?: StageCode, name = 'Test food') => ({ name, earliestStage });

describe('rulesStageCheck — 7 × 7 stage × earliestStage table (T17)', () => {
  const cases = STAGE_CODES.flatMap((stage) => STAGE_CODES.map((earliest) => [stage, earliest] as const));

  it.each(cases)('stage %s, earliestStage %s (preparation as_is)', (stage, earliest) => {
    const result = rulesStageCheck({ food: food(earliest, 'Thing'), preparation: 'as_is', stage });
    if (stage === 'npo') {
      expect(result).toEqual({
        outcome: 'not_typical',
        ruleId: 'stage.npo_any_intake',
        messageKey: 'stage.npo',
        params: {},
        stageCode: 'npo',
      });
    } else if (stageOrder(earliest) <= stageOrder(stage)) {
      expect(result).toEqual({ outcome: 'typical' });
    } else {
      expect(result).toEqual({
        outcome: 'not_typical',
        ruleId: 'stage.earliest_after_current',
        messageKey: 'stage.not_typical',
        params: {
          stageName: STAGE_MESSAGE_NAMES[stage],
          foodName: 'Thing',
          earliestStageName: STAGE_MESSAGE_NAMES[earliest],
        },
        stageCode: stage,
      });
    }
  });

  it('counts: 6 NPO-row results plus 15 not-typical cells among the other 42', () => {
    const outcomes = cases.map(([stage, earliest]) =>
      rulesStageCheck({ food: food(earliest), preparation: 'as_is', stage }),
    );
    expect(outcomes.filter((r) => r.outcome === 'not_typical')).toHaveLength(7 + 15);
    expect(outcomes.filter((r) => r.outcome === 'typical')).toHaveLength(27);
  });
});

describe('special cases (T17)', () => {
  it('AC16: Apple, raw with skin (regular) at Full liquid → not typical with exact params', () => {
    expect(
      rulesStageCheck({ food: food('regular', 'Apple, raw with skin'), preparation: 'raw', stage: 'full_liquid' }),
    ).toEqual({
      outcome: 'not_typical',
      ruleId: 'stage.earliest_after_current',
      messageKey: 'stage.not_typical',
      params: { stageName: 'Full liquid', foodName: 'Apple, raw with skin', earliestStageName: 'Regular' },
      stageCode: 'full_liquid',
    });
  });

  it('AC19: NPO flags any food, including water and foods with unknown earliestStage', () => {
    for (const f of [food('clear_liquid', 'Water'), food(undefined, 'Custard')]) {
      for (const preparation of PREPARATION_CODES) {
        expect(rulesStageCheck({ food: f, preparation, stage: 'npo' })).toMatchObject({
          outcome: 'not_typical',
          ruleId: 'stage.npo_any_intake',
        });
      }
    }
  });

  it('AC20: unknown earliestStage → unknown (no note) at every non-NPO stage', () => {
    for (const stage of STAGE_CODES.filter((s) => s !== 'npo')) {
      expect(rulesStageCheck({ food: food(undefined), preparation: 'boiled', stage })).toEqual({ outcome: 'unknown' });
    }
  });

  it('AC21: no stage → none, whatever the food', () => {
    expect(rulesStageCheck({ food: food('regular'), preparation: 'fried', stage: undefined })).toEqual({
      outcome: 'none',
    });
    expect(rulesStageCheck({ food: food(undefined), preparation: 'as_is', stage: undefined })).toEqual({
      outcome: 'none',
    });
  });

  it('pureed modifier: a later-stage food prepared pureed counts as Pureed', () => {
    expect(effectiveEarliestStage('regular', 'pureed')).toBe('pureed');
    expect(effectiveEarliestStage('soft', 'pureed')).toBe('pureed');
    expect(effectiveEarliestStage('clear_liquid', 'pureed')).toBe('clear_liquid');
    expect(rulesStageCheck({ food: food('regular'), preparation: 'pureed', stage: 'pureed' })).toEqual({
      outcome: 'typical',
    });
    expect(
      rulesStageCheck({ food: food('regular', 'Carrots, raw'), preparation: 'pureed', stage: 'full_liquid' }),
    ).toMatchObject({
      outcome: 'not_typical',
      params: { earliestStageName: 'Pureed' },
    });
  });

  it('fried modifier: anything fried counts as Regular', () => {
    expect(effectiveEarliestStage('soft', 'fried')).toBe('regular');
    expect(effectiveEarliestStage('regular', 'fried')).toBe('regular');
    expect(
      rulesStageCheck({ food: food('soft', 'Fish, soft'), preparation: 'fried', stage: 'low_residue' }),
    ).toMatchObject({
      outcome: 'not_typical',
      params: { stageName: 'Low-residue', earliestStageName: 'Regular' },
    });
    expect(rulesStageCheck({ food: food('soft'), preparation: 'fried', stage: 'regular' })).toEqual({
      outcome: 'typical',
    });
  });

  it('Q-004-4 linear order: Low-residue accepts Soft foods and rejects Regular ones', () => {
    expect(rulesStageCheck({ food: food('soft'), preparation: 'as_is', stage: 'low_residue' })).toEqual({
      outcome: 'typical',
    });
    expect(rulesStageCheck({ food: food('regular'), preparation: 'as_is', stage: 'low_residue' }).outcome).toBe(
      'not_typical',
    );
    expect(rulesStageCheck({ food: food('low_residue'), preparation: 'baked', stage: 'soft' }).outcome).toBe(
      'not_typical',
    );
  });

  it('AC24: a backdated meal uses the stage open at eatenAt that the caller passes (stageAt)', () => {
    const entries = [
      buildDietStageEntry({
        id: 'aaaaaaaa-0000-4000-8000-000000000001',
        stageCode: 'pureed',
        startedAt: '2026-10-10T05:00:00.000Z',
        endedAt: '2026-10-18T05:00:00.000Z',
        direction: 'start',
      }),
      buildDietStageEntry({
        id: 'aaaaaaaa-0000-4000-8000-000000000002',
        stageCode: 'soft',
        startedAt: '2026-10-18T05:00:00.000Z',
        direction: 'advance',
      }),
    ];
    const eggs = food('soft', 'Scrambled eggs');
    const backdated = stageAt(entries, '2026-10-15T13:00:00.000Z')?.stageCode;
    expect(backdated).toBe('pureed');
    expect(rulesStageCheck({ food: eggs, preparation: 'other', stage: backdated })).toMatchObject({
      outcome: 'not_typical',
      stageCode: 'pureed',
      params: { stageName: 'Pureed', earliestStageName: 'Soft foods' },
    });
    const now = stageAt(entries, '2026-10-25T13:00:00.000Z')?.stageCode;
    expect(rulesStageCheck({ food: eggs, preparation: 'other', stage: now })).toEqual({ outcome: 'typical' });
  });
});

describe('STAGE_MESSAGE_NAMES', () => {
  it('equals the UX short names in features/diet-stages/strings.ts', () => {
    expect(STAGE_MESSAGE_NAMES).toEqual(dietStageStrings.stage.short);
  });
});
