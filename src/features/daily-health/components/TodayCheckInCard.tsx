// Today check-in card (spec 006 AC1, AC6; UX §6.2): "How are you today? [Check in ▸]" until today's check-in exists,
// then the compact "Checked in · Overall 6 · Pain 3 [Edit]" (fields shown only if set). Both open today's check-in
// and return to Today. Neutral copy: never mentions a missed day (AC33).
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import type { LocalDateString } from '../../../domain/schemas/common';
import { journalDayPath, useToday } from '../../_shared';
import { checkInPath } from '../routes';
import { dailyHealthStrings as s } from '../strings';
import type { CheckInRouteState } from './CheckInForm';
import { buttonClass, labelClass, listCardClass, metaClass, rowClass, tileClass } from '../../../ui/classes';
import { Icon } from '../../../ui/Icon';

export function TodayCheckInCard() {
  return <CheckInCard date={useToday()} returnTo="/today" />;
}

/** The same card on a Journal day (spec 016 FR-7; 006 AC30, AC33): Done returns there. */
export function JournalCheckInCard({ date }: { date: LocalDateString }) {
  return <CheckInCard date={date} returnTo={journalDayPath(date)} />;
}

function CheckInCard({ date, returnTo }: { date: LocalDateString; returnTo: string }) {
  const { repos } = useServices();
  const today = useToday();
  const navigate = useNavigate();
  const prompt = date === today ? s.today.prompt : s.today.promptPast;
  const stored = useLiveQuery(async () => ({ row: await repos.dailyHealth.getByLocalDate(date) }), [repos, date]);
  if (stored === undefined) return null;
  const open = () => navigate(checkInPath(date), { state: { returnTo } satisfies CheckInRouteState });
  const { row } = stored;

  // A day after today exists only after travelling west (016 E5): what was logged shows, but it can't be opened yet.
  const later = date > today;
  if (row === undefined) {
    return later ? null : (
      <div className={listCardClass} role="group" aria-label={prompt}>
        <div className={rowClass}>
          <SunTile />
          <span className={`${labelClass} min-w-0 flex-1`}>{prompt}</span>
          <button type="button" className={`${buttonClass('text')} c-cover`} onClick={open}>
            {s.today.checkIn} <Icon name="chevron-right" size={18} />
          </button>
        </div>
      </div>
    );
  }
  const parts: string[] = [s.today.checkedIn];
  if (row.overall !== undefined) parts.push(s.today.field(s.feelings.overall, row.overall));
  if (row.pain !== undefined) parts.push(s.today.field(s.feelings.pain, row.pain));
  return (
    <div className={listCardClass} role="group" aria-label={s.today.checkedIn}>
      <div className={rowClass}>
        <SunTile />
        <span className="min-w-0 flex-1">{parts.join(' · ')}</span>
        {!later && (
          <button type="button" className={`${buttonClass('text')} c-cover`} onClick={open}>
            {s.today.edit}
          </button>
        )}
      </div>
    </div>
  );
}

const SunTile = () => (
  <span className={tileClass}>
    <Icon name="sun" size={20} />
  </span>
);

/** Quick-add Check-in tile status (AC6): "Done ✓" when the check-in of today, or of the Journal day being added to, exists; the tile still opens the form. */
export function CheckInTileStatus({ day }: { day?: LocalDateString }) {
  const { repos } = useServices();
  const today = useToday();
  const date = day ?? today;
  const row = useLiveQuery(async () => (await repos.dailyHealth.getByLocalDate(date)) ?? null, [repos, date]);
  if (row === undefined || row === null) return null;
  return (
    <span className={metaClass}>
      {s.today.tileDone} <span aria-hidden="true">✓</span>
    </span>
  );
}
