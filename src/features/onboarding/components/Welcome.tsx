import { useNavigate } from 'react-router-dom';
import { MovedNote } from '../../../app/pwa/MovedNote';
import { ScreenHeading } from '../../../app/shell/ScreenHeading';
import { WelcomeRestoreLink } from '../../data-transfer';
import { onboardingStrings as s } from '../strings';
import { SETUP_STEP_PATHS } from '../routes';
import { buttonClass, saveBarClass } from '../../../ui/classes';

/** `/welcome` (spec 002 AC1, UX §6.1). */
export function Welcome() {
  const navigate = useNavigate();
  return (
    <div className="flex min-h-[calc(100dvh-1.5rem)] flex-col gap-4 [&>.c-save-bar]:-mx-(--gutter) [&>.c-save-bar]:mt-auto">
      <ScreenHeading name={s.screens.welcome} text={s.welcome.title} />
      <MovedNote place="welcome" />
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
      <div className={`${saveBarClass} flex flex-col gap-2`}>
        <button type="button" className={buttonClass('primary')} onClick={() => navigate(SETUP_STEP_PATHS[0])}>
          {s.welcome.getStarted}
        </button>
        <WelcomeRestoreLink />
      </div>
    </div>
  );
}
