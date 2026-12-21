import { Link } from 'react-router-dom';
import { useCurrentStage } from '../hooks/useCurrentStage';
import { dietStageStrings as s } from '../strings';
import { stageShortLabel } from './stage-labels';

/** Today header badge (spec 003 AC5, AC6; UX §3.5 `StageBadge`): `[ ⑤ Soft foods ▸ ]` or dashed "Set diet stage ▸". */
export function StageBadgeContainer() {
  const current = useCurrentStage();
  if (current === undefined) return null;
  const label = current === null ? s.badge.setStage : stageShortLabel(current.stageCode);
  return (
    <Link to="/progress/stage" className={current === null ? 'stage-badge stage-badge--empty' : 'stage-badge'}>
      {label} <span aria-hidden="true">▸</span>
    </Link>
  );
}
