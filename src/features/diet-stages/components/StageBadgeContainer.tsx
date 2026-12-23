import { Link } from 'react-router-dom';
import { useCurrentStage } from '../hooks/useCurrentStage';
import { dietStageStrings as s } from '../strings';
import { stageShortLabel } from './stage-labels';
import { Icon } from '../../../ui/Icon';

const PILL =
  'inline-flex min-h-target items-center gap-1 rounded-full border px-4 py-2 font-semibold text-foreground no-underline';
const BADGE = `${PILL} border-transparent bg-card shadow-panel`;
const EMPTY_BADGE = `${PILL} border-dashed border-input`;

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
