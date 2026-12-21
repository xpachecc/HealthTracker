// Direction of a stage period relative to its predecessor (spec 003 §Behavior, AC10). Always derived; never shown.
import { stageOrder, type StageCode } from '../reference/diet-stages';
import type { DietStageDirection } from '../schemas/diet-stage-entry';

/** No predecessor → `start`; higher order → `advance`; lower → `regress`; same order → `change`. */
export function deriveDirection(prev: StageCode | undefined, next: StageCode): DietStageDirection {
  if (prev === undefined) return 'start';
  const delta = stageOrder(next) - stageOrder(prev);
  if (delta > 0) return 'advance';
  if (delta < 0) return 'regress';
  return 'change';
}
