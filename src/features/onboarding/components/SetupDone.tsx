import { useNavigate } from 'react-router-dom';
import { ScreenHeading } from '../../../app/shell/ScreenHeading';
import { useCurrentStageLabel } from '../../diet-stages';
import { dayCountersLine, useDayCounters } from '../../profile';
import { onboardingStrings as s } from '../strings';
import { buttonClass, saveBarClass } from '../../../ui/classes';

/** `/setup/done` (spec 002 AC21): counters if known, current stage if set, backup tip. */
export function SetupDone() {
  const navigate = useNavigate();
  const counters = dayCountersLine(useDayCounters());
  const stage = useCurrentStageLabel();
  return (
    <div className="flex min-h-[calc(100dvh-2rem)] flex-col gap-4 [&>.ui-sticky-save]:-mx-(--gutter) [&>.ui-sticky-save]:mt-auto">
      <ScreenHeading name={s.screens.setup} text={s.done.title} />
      {counters !== undefined && <p>{counters}</p>}
      {stage !== undefined && <p>{s.done.stage(stage)}</p>}
      <p>{s.done.tip}</p>
      <div className={`ui-sticky-save ${saveBarClass} flex flex-col gap-2`}>
        <button type="button" className={buttonClass('primary')} onClick={() => navigate('/today')}>
          {s.done.goToToday}
        </button>
      </div>
    </div>
  );
}
