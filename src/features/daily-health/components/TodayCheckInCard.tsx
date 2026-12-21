// Today check-in card (spec 006 AC1, AC6; UX §6.2): "How are you today? [Check in ▸]" until today's check-in exists,
// then the compact "☀ Checked in · Overall 6 · Pain 3 [Edit]" (fields shown only if set). Both open today's check-in
// and return to Today. Neutral copy: never mentions a missed day (AC33).
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import { useToday } from '../../_shared';
import { checkInPath } from '../routes';
import { dailyHealthStrings as s } from '../strings';
import type { CheckInRouteState } from './CheckInForm';

export function TodayCheckInCard() {
  const { repos } = useServices();
  const today = useToday();
  const navigate = useNavigate();
  const stored = useLiveQuery(async () => ({ row: await repos.dailyHealth.getByLocalDate(today) }), [repos, today]);
  if (stored === undefined) return null;
  const open = () => navigate(checkInPath(today), { state: { returnTo: '/today' } satisfies CheckInRouteState });
  const { row } = stored;

  if (row === undefined) {
    return (
      <div className="meal-tile checkin-today" role="group" aria-label={s.today.prompt}>
        <span className="t-label">{s.today.prompt}</span>
        <button type="button" className="ui-button ui-button--primary" onClick={open}>
          {s.today.checkIn} <span aria-hidden="true">▸</span>
        </button>
      </div>
    );
  }
  const parts: string[] = [s.today.checkedIn];
  if (row.overall !== undefined) parts.push(s.today.field(s.feelings.overall, row.overall));
  if (row.pain !== undefined) parts.push(s.today.field(s.feelings.pain, row.pain));
  return (
    <div className="meal-tile checkin-today" role="group" aria-label={s.today.checkedIn}>
      <span>
        <span aria-hidden="true">☀ </span>
        {parts.join(' · ')}
      </span>
      <button type="button" className="ui-button ui-button--text" onClick={open}>
        {s.today.edit}
      </button>
    </div>
  );
}

/** Quick-add Check-in tile status (AC6): "Done ✓" when today's check-in exists; the tile still opens the form. */
export function CheckInTileStatus() {
  const { repos } = useServices();
  const today = useToday();
  const row = useLiveQuery(async () => (await repos.dailyHealth.getByLocalDate(today)) ?? null, [repos, today]);
  if (row === undefined || row === null) return null;
  return (
    <span className="t-meta">
      {s.today.tileDone} <span aria-hidden="true">✓</span>
    </span>
  );
}
