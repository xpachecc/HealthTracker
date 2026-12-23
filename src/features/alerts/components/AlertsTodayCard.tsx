// Today: a "2 notes" link beside the Entries heading (UX §6.2), shown only while unread notes exist.
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import { buttonClass } from '../../../ui/classes';
import { alertStrings as s } from '../strings';

export function AlertsTodayCard() {
  const { repos } = useServices();
  const count = useLiveQuery(async () => (await repos.alerts.listUnread()).length, [repos.alerts]);
  if (count === undefined || count === 0) return null;
  return (
    <Link to="/alerts" className={`${buttonClass('text')} me-[-13px]`} aria-label={s.today.card(count)}>
      {s.today.notes(count)}
    </Link>
  );
}
