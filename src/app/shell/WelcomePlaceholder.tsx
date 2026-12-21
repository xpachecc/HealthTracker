import { appStrings } from '../strings';
import { ScreenHeading } from './ScreenHeading';

/** `/welcome` placeholder until spec 002 adds first-run setup. */
export function WelcomePlaceholder() {
  return (
    <>
      <ScreenHeading name={appStrings.screens.welcome} text={appStrings.welcome.title} />
      <p>{appStrings.welcome.body}</p>
    </>
  );
}
