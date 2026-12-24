import { Link } from 'react-router-dom';
import { profileSummary } from '../../../domain/profile/summary';
import type { LinkRenderProps } from '../../../ui/BottomNav';
import { ListRow } from '../../../ui/ListRow';
import { useProfile } from '../hooks/useProfile';
import { profileStrings } from '../strings';
import { summaryLine } from './format';

const link = ({ href, children, ...props }: LinkRenderProps) => (
  <Link to={href} {...props}>
    {children}
  </Link>
);

/** More → "Your profile" with its live summary line (AC36). */
export function MoreProfileRow() {
  const profile = useProfile();
  return <ListRow icon="user" title={profileStrings.more.profile} meta={summaryLine(profileSummary(profile ?? undefined))} href="/more/profile" renderLink={link} />;
}

/** More → "Care team". */
export function MoreCareTeamRow() {
  return <ListRow icon="team" title={profileStrings.more.careTeam} href="/more/care-team" renderLink={link} />;
}
