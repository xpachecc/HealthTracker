// "Set your diet stage to get stage notes ▸" when no stage was open at the meal time (spec 004 AC21; UX §6.4).
import { Link } from 'react-router-dom';
import { stageAt } from '../../../domain/diet/stage-at';
import { useStageHistory } from '../../diet-stages';
import { mealStrings as s } from '../strings';
import { metaClass } from '../../../ui/classes';

export function StagePromptHeader({ eatenAt }: { eatenAt: string }) {
  const history = useStageHistory();
  if (history === undefined || stageAt(history, eatenAt) !== undefined) return null;
  return (
    <p className={metaClass}>
      <Link to="/progress/stage">{s.notes.setStagePrompt}</Link>
    </p>
  );
}
