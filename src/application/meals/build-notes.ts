// Stage and constraint notes for meal items (spec 004 §B7–§B9, AC16–AC24). Pure. Used by both `MealService.logMeal`
// (stored Alerts) and `MealService.previewNotes` (inline notes), so the inline note and the stored Alert are identical.
import { matchConstraints, type ProfileConstraints } from '../../domain/alerts/constraint-match';
import { constraintMessageParams, renderAlertMessage, toStoredMessage } from '../../domain/alerts/messages';
import { rulesStageCheck, type StageRuleResult } from '../../domain/alerts/stage-rules';
import type { StageCode } from '../../domain/reference/diet-stages';
import type { Preparation } from '../../domain/reference/preparations';
import type { Food } from '../../domain/schemas/food';

export const CONSTRAINT_RULE_ID = 'constraint.match';

export type NoteFood = Pick<Food, 'name' | 'nameKey' | 'tags' | 'earliestStage'>;

export interface NoteItemInput {
  itemId: string;
  preparation: Preparation;
  food: NoteFood;
}

/** One future Alert (one per item and rule, §B9). `message` is the stored form (no inline suffix, ≤ 600 chars). */
export interface NoteSpec {
  itemId: string;
  ruleId: string;
  messageKey: 'stage.not_typical' | 'stage.npo' | 'constraint.match';
  messageParams: Record<string, string>;
  message: string;
  /** Stage snapshot (stage notes only). */
  stageCode?: StageCode;
  dedupKey: string;
}

export interface ItemNote {
  itemId: string;
  /** `unknown` → the `meta` line "No typical stage set for this food." (AC20); `none` → no stage at `eatenAt` (AC21). */
  stageOutcome: StageRuleResult['outcome'];
  /** Stage note first, then the constraint note. */
  notes: NoteSpec[];
}

export const EMPTY_CONSTRAINTS: ProfileConstraints = { allergies: [], intolerances: [], preferences: [] };

export function buildItemNotes(
  items: readonly NoteItemInput[],
  stage: StageCode | undefined,
  constraints: ProfileConstraints,
): ItemNote[] {
  return items.map(({ itemId, preparation, food }) => {
    const notes: NoteSpec[] = [];
    const stageResult = rulesStageCheck({ food, preparation, stage });
    if (stageResult.outcome === 'not_typical') {
      notes.push({
        itemId,
        ruleId: stageResult.ruleId,
        messageKey: stageResult.messageKey,
        messageParams: stageResult.params,
        message: toStoredMessage(renderAlertMessage(stageResult.messageKey, stageResult.params)),
        stageCode: stageResult.stageCode,
        dedupKey: `stage:${itemId}:${stageResult.ruleId}`,
      });
    }
    const matches = matchConstraints(food, constraints);
    if (matches.length > 0) {
      const params = constraintMessageParams(matches);
      notes.push({
        itemId,
        ruleId: CONSTRAINT_RULE_ID,
        messageKey: 'constraint.match',
        messageParams: params,
        message: toStoredMessage(renderAlertMessage('constraint.match', params)),
        dedupKey: `constraint:${itemId}`,
      });
    }
    return { itemId, stageOutcome: stageResult.outcome, notes };
  });
}
