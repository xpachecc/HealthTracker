import { useNavigate } from 'react-router-dom';
import { ScreenHeading } from '../../../app/shell/ScreenHeading';
import { useCurrentStageLabel } from '../../diet-stages';
import { dayCountersLine, useDayCounters } from '../../profile';
import { onboardingStrings as s } from '../strings';

/** `/setup/done` (spec 002 AC21): counters if known, current stage if set, backup tip. */
export function SetupDone() {
  const navigate = useNavigate();
  const counters = dayCountersLine(useDayCounters());
  const stage = useCurrentStageLabel();
  return (
    <div className="onboarding-screen">
      <ScreenHeading name={s.screens.setup} text={s.done.title} />
      {counters !== undefined && <p>{counters}</p>}
      {stage !== undefined && <p>{s.done.stage(stage)}</p>}
      <p>{s.done.tip}</p>
      <div className="ui-sticky-save onboarding-actions">
        <button type="button" className="ui-button ui-button--primary" onClick={() => navigate('/today')}>
          {s.done.goToToday}
        </button>
      </div>
    </div>
  );
}
