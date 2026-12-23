import { Link } from 'react-router-dom';
import { useCurrentStage } from '../hooks/useCurrentStage';
import { dietStageStrings as s } from '../strings';
import { stageShortLabel } from './stage-labels';
import { Icon } from '../../../ui/Icon';

const ROW = 'c-cover flex min-h-target items-center justify-between gap-3 font-semibold text-foreground';
/** Covers its card, which also shows the day counts. */
const BADGE = `${ROW} bg-card px-4 py-3`;
const EMPTY_BADGE = `${ROW} m-2 rounded-control border border-dashed border-input px-2 py-2`;

/** Today header badge (spec 003 AC5, AC6; UX §3.5 `StageBadge`): `[ ⑤ Soft foods ▸ ]` or dashed "Set diet stage ▸". */
export function StageBadgeContainer() {
  const current = useCurrentStage();
  if (current === undefined) return null;
  const label = current === null ? s.badge.setStage : stageShortLabel(current.stageCode);
  return (
    <Link to="/progress/stage" className={current === null ? EMPTY_BADGE : BADGE}>
      {label} <Icon name="chevron-right" size={18} />
    </Link>
  );
}
