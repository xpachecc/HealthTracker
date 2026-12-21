// Today card "N notes to look at [View]" (UX §6.2), shown only while unread notes exist.
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import { AlertCard } from '../../../ui/AlertCard';
import { alertStrings as s } from '../strings';

export function AlertsTodayCard() {
  const { repos } = useServices();
  const count = useLiveQuery(async () => (await repos.alerts.listUnread()).length, [repos.alerts]);
  if (count === undefined || count === 0) return null;
  return (
    <AlertCard variant="info" label={s.detail.title}>
      <p>
        {s.today.card(count)} <Link to="/alerts">{s.today.view}</Link>
      </p>
    </AlertCard>
  );
}
