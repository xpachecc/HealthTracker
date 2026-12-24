// `/journal` and `/journal/:date` (spec 016): the list of days, or one day. An address without a real date shows the
// list (E6).
import { useLocation } from 'react-router-dom';
import { dayOfPath } from '../../features/_shared';
import { JournalDay } from './JournalDay';
import { JournalDayList } from './JournalDayList';

export function JournalScreen() {
  const date = dayOfPath(useLocation().pathname);
  // Keyed, so a message about one day never shows on another.
  return date === undefined ? <JournalDayList /> : <JournalDay key={date} date={date} />;
}
