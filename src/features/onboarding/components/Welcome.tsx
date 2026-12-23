import { useNavigate } from 'react-router-dom';
import { ScreenHeading } from '../../../app/shell/ScreenHeading';
import { WelcomeRestoreLink } from '../../data-transfer';
import { onboardingStrings as s } from '../strings';
import { SETUP_STEP_PATHS } from '../routes';
import { buttonClass, saveBarClass } from '../../../ui/classes';

/** `/welcome` (spec 002 AC1, UX §6.1). */
export function Welcome() {
  const navigate = useNavigate();
  return (
    <div className="flex min-h-[calc(100dvh-2rem)] flex-col gap-4 [&>.ui-sticky-save]:-mx-(--gutter) [&>.ui-sticky-save]:mt-auto">
      <ScreenHeading name={s.screens.welcome} text={s.welcome.title} />
      <p>{s.welcome.intro}</p>
      <ul className="flex flex-col gap-3">
        {s.welcome.statements.map((statement) => (
          <li key={statement} className="flex gap-3">
            <span aria-hidden="true" className="font-semibold text-primary">
              {'✓ '}
            </span>
            <span>{statement}</span>
          </li>
        ))}
      </ul>
      <div className={`ui-sticky-save ${saveBarClass} flex flex-col gap-2`}>
        <button type="button" className={buttonClass('primary')} onClick={() => navigate(SETUP_STEP_PATHS[0])}>
          {s.welcome.getStarted}
        </button>
        <WelcomeRestoreLink />
      </div>
    </div>
  );
}
