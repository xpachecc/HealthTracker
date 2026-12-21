import { useNavigate } from 'react-router-dom';
import { ScreenHeading } from '../../../app/shell/ScreenHeading';
import { WelcomeRestoreLink } from '../../data-transfer';
import { onboardingStrings as s } from '../strings';
import { SETUP_STEP_PATHS } from '../routes';

/** `/welcome` (spec 002 AC1, UX §6.1). */
export function Welcome() {
  const navigate = useNavigate();
  return (
    <div className="onboarding-screen">
      <ScreenHeading name={s.screens.welcome} text={s.welcome.title} />
      <p>{s.welcome.intro}</p>
      <ul className="onboarding-statements">
        {s.welcome.statements.map((statement) => (
          <li key={statement}>
            <span aria-hidden="true">✓ </span>
            {statement}
          </li>
        ))}
      </ul>
      <div className="ui-sticky-save onboarding-actions">
        <button type="button" className="ui-button ui-button--primary" onClick={() => navigate(SETUP_STEP_PATHS[0])}>
          {s.welcome.getStarted}
        </button>
        <WelcomeRestoreLink />
      </div>
    </div>
  );
}
