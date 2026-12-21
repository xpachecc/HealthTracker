// Stage-check rule (spec 004 §B7, AC16, AC19–AC21, AC24; ADR-0005). Pure. The caller supplies the stage open at
// `eatenAt` (`stageAt(entries, eatenAt)?.stageCode`, spec 003), so backdated meals use the stage of their own time.
// Informative only: an outcome never blocks saving.
import { stageOrder, type StageCode } from '../reference/diet-stages';
import type { Preparation } from '../reference/preparations';
import type { Food } from '../schemas/food';

export const STAGE_RULE_IDS = {
  npo: 'stage.npo_any_intake',
  earliestAfterCurrent: 'stage.earliest_after_current',
} as const;
export type StageRuleId = (typeof STAGE_RULE_IDS)[keyof typeof STAGE_RULE_IDS];

/** Message keys (spec 004 §B9) rendered by `domain/alerts/messages.ts`. */
export const STAGE_MESSAGE_KEYS = { npo: 'stage.npo', notTypical: 'stage.not_typical' } as const;
export type StageMessageKey = (typeof STAGE_MESSAGE_KEYS)[keyof typeof STAGE_MESSAGE_KEYS];

/**
 * Stage names used inside stored note text (reviewed wording, ADR-0013). They equal the short names of UX §3.5
 * (`features/diet-stages/strings.ts`), checked by `stage-rules.test.ts`.
 */
export const STAGE_MESSAGE_NAMES: Readonly<Record<StageCode, string>> = {
  npo: 'NPO',
  clear_liquid: 'Clear liquid',
  full_liquid: 'Full liquid',
  pureed: 'Pureed',
  soft: 'Soft foods',
  low_residue: 'Low-residue',
  regular: 'Regular',
};

export interface StageCheckInput {
  food: Pick<Food, 'name' | 'earliestStage'>;
  preparation: Preparation;
  /** Stage open at `eatenAt`; `undefined` when no stage was set at that time. */
  stage: StageCode | undefined;
}

export type StageRuleResult =
  | { outcome: 'none' | 'typical' | 'unknown' }
  | {
      outcome: 'not_typical';
      ruleId: StageRuleId;
      messageKey: StageMessageKey;
      params: Record<string, string>;
      stageCode: StageCode;
    };

/** Effective earliest stage after the preparation modifiers (Q-004-3 proposal). */
export function effectiveEarliestStage(earliest: StageCode, preparation: Preparation): StageCode {
  if (preparation === 'pureed' && stageOrder(earliest) > stageOrder('pureed')) return 'pureed';
  if (preparation === 'fried' && stageOrder(earliest) < stageOrder('regular')) return 'regular';
  return earliest;
}

/**
 * B7: no stage → `none`; NPO → `not_typical` for every item; unknown `earliestStage` → `unknown` (no Alert in v1);
 * else `typical` when `order(effective) ≤ order(stage)`, otherwise `not_typical`. The order is linear (Q-004-4).
 */
export function rulesStageCheck({ food, preparation, stage }: StageCheckInput): StageRuleResult {
  if (stage === undefined) return { outcome: 'none' };
  if (stage === 'npo') {
    return {
      outcome: 'not_typical',
      ruleId: STAGE_RULE_IDS.npo,
      messageKey: STAGE_MESSAGE_KEYS.npo,
      params: {},
      stageCode: stage,
    };
  }
  if (food.earliestStage === undefined) return { outcome: 'unknown' };
  const effective = effectiveEarliestStage(food.earliestStage, preparation);
  if (stageOrder(effective) <= stageOrder(stage)) return { outcome: 'typical' };
  return {
    outcome: 'not_typical',
    ruleId: STAGE_RULE_IDS.earliestAfterCurrent,
    messageKey: STAGE_MESSAGE_KEYS.notTypical,
    params: {
      stageName: STAGE_MESSAGE_NAMES[stage],
      foodName: food.name,
      earliestStageName: STAGE_MESSAGE_NAMES[effective],
    },
    stageCode: stage,
  };
}
