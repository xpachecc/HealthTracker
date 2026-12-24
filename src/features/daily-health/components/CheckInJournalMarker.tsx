// Journal day contributions (spec 006 AC30, AC33): a check-in marker only when that date has a check-in (nothing at
// all otherwise — no missed-day copy), and a "Check-in" entry under "Add entry for this day". Both open
// `/log/checkin/<date>` and Done returns to the Journal day.
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import type { LocalDateString } from '../../../domain/schemas/common';
import { checkInPath } from '../routes';
import { dailyHealthStrings as s } from '../strings';
import type { CheckInRouteState } from './CheckInForm';
import { chipClass, flushTextButtonClass } from '../../../ui/classes';

function useOpenCheckIn(date: LocalDateString) {
  const navigate = useNavigate();
  return () => navigate(checkInPath(date), { state: { returnTo: `/journal/${date}` } satisfies CheckInRouteState });
}

export function CheckInJournalMarker({ date }: { date: LocalDateString }) {
  const { repos } = useServices();
  const open = useOpenCheckIn(date);
  const row = useLiveQuery(async () => (await repos.dailyHealth.getByLocalDate(date)) ?? null, [repos, date]);
  if (row === undefined || row === null) return null;
  return (
    <button type="button" className={flushTextButtonClass} onClick={open}>
      {s.journal.marker} <span aria-hidden="true">✓</span>
    </button>
  );
}

export function CheckInJournalAddEntry({ date }: { date: LocalDateString }) {
  const open = useOpenCheckIn(date);
  return (
    <button type="button" className={chipClass()} onClick={open}>
      {s.journal.add}
    </button>
  );
}
