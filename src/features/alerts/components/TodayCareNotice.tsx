// The compact red-flag notice at the top of Today (spec 005 AC27, AC29, AC30): shown while any live red-flag alert is
// unread — right after a save (the reaction form lands on Today) and until Dismiss or Details marks it read.
import { useLiveQuery } from 'dexie-react-hooks';
import { useServices } from '../../../app/providers';
import { RedFlagNotice } from './RedFlagNotice';

export function TodayCareNotice() {
  const { repos } = useServices();
  const alerts = useLiveQuery(() => repos.alerts.listUnreadRedFlags(), [repos.alerts]);
  if (alerts === undefined || alerts.length === 0) return null;
  return <RedFlagNotice alerts={alerts} />;
}
