// `/journal/<date>` (spec 016 FR-6 to FR-11): everything logged on one day, with Today's rows and actions, and Add for
// that day. Rows, delete and Undo come from the enabled modules' `journalSources`.
import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type ComponentType } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import type { JournalEntry, JournalEntryRowProps, JournalSource } from '../../application/modules/types';
import { addDays } from '../../domain/journal/day-list';
import type { LocalDateString } from '../../domain/schemas/common';
import { journalDayPath, savedOnOf, useToday } from '../../features/_shared';
import { EmptyState } from '../../ui/EmptyState';
import { Icon } from '../../ui/Icon';
import { Snackbar } from '../../ui/Snackbar';
import { buttonClass, headingClass, listCardClass } from '../../ui/classes';
import { useEnabledModules, useServices } from '../providers';
import { appStrings } from '../strings';
import { QuickAddSheet } from './QuickAddSheet';
import { ScreenHeading } from './ScreenHeading';
import { JournalLoadError } from './JournalLoadError';
import { dayName, formatDay, shortDay } from './journal-day-name';

const s = appStrings.journal;

type Entries = NonNullable<JournalSource['entries']>;
interface Row {
  entry: JournalEntry;
  source: Entries;
}

export function JournalDay({ date }: { date: LocalDateString }) {
  const { repos, clock, services } = useServices();
  const today = useToday();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [attempt, setAttempt] = useState(0);
  const [adding, setAdding] = useState(false);
  const [deleted, setDeleted] = useState<Row | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const modules = useEnabledModules();
  const sources = modules.flatMap((module) => module.journalSources ?? []).flatMap((source) => source.entries ?? []);
  const parts = modules
    .flatMap((module) => module.journalContributions ?? [])
    .sort((a, b) => a.order - b.order)
    .map(({ id, component }) => ({ id, Component: component as ComponentType<{ date: LocalDateString }> }));
  const key = modules.map((module) => module.id).join(',');

  const rows = useLiveQuery(async (): Promise<Row[] | 'failed'> => {
    try {
      const found = await Promise.all(
        sources.map(async (source) => (await source.load({ repos, clock }, date)).map((entry) => ({ entry, source }))),
      );
      return found.flat().sort((a, b) => Date.parse(b.entry.at) - Date.parse(a.entry.at));
    } catch {
      return 'failed';
    }
    // `key` stands for `sources`, which is a new array on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repos, clock, date, key, attempt]);

  // A day after today only exists after travelling west (E5); without entries it isn't a day to show (E6).
  const later = date > today;
  if (later && Array.isArray(rows) && rows.length === 0 && deleted === undefined) return <Navigate to="/journal" replace />;

  const name = dayName(date, today);
  // Today and Yesterday also say their date; other days are named by it.
  const full = name === shortDay(date, today) ? undefined : formatDay(date, { weekday: 'long', month: 'long', day: 'numeric' });

  const act = (work: Promise<unknown>, then?: () => void) => {
    setFailed(false);
    work.then(then, () => setFailed(true));
  };
  const savedOn = savedOnOf(state);
  // The heading holds the focus, so it stays in place while the entries load.
  return (
    <div className="flex flex-col gap-4">
      <ScreenHeading name={appStrings.screens.journal} text={name} subtitle={full} lead={{ to: '/journal' }} />
      <nav aria-label={s.otherDays} className="-mt-2 flex flex-wrap items-center justify-between gap-x-2">
        <DayStep date={addDays(date, -1)} today={today} back />
        {date < today && <DayStep date={addDays(date, 1)} today={today} />}
      </nav>
      {parts.map(({ id, Component }) => (
        <Component key={id} date={date} />
      ))}
      <section aria-labelledby="journal-entries" className="flex flex-col gap-3">
        <h2 id="journal-entries" className={`${headingClass} mt-2`}>
          {appStrings.today.entries}
        </h2>
        {rows === 'failed' ? (
          <JournalLoadError onRetry={() => setAttempt(attempt + 1)} />
        ) : rows === undefined ? null : rows.length === 0 ? (
          <div className={listCardClass}>
            <EmptyState message={s.dayEmpty} />
          </div>
        ) : (
          <ul className={listCardClass}>
            {rows.map((row) => {
              const { Row: EntryRow } = row.source as { Row: ComponentType<JournalEntryRowProps> };
              return (
                <EntryRow
                  key={row.entry.id}
                  entry={row.entry}
                  onDelete={() => act(row.source.remove(services, row.entry.id), () => setDeleted(row))}
                />
              );
            })}
          </ul>
        )}
        {failed && <p role="alert">{s.changeFailed}</p>}
        {!later && (
          <button type="button" className={buttonClass('secondary')} onClick={() => setAdding(true)}>
            <Icon name="add" size={20} />
            {s.addToDay}
          </button>
        )}
      </section>
      {deleted !== undefined ? (
        <Snackbar
          key={deleted.entry.id}
          message={deleted.entry.deletedText}
          actionLabel={s.undo}
          onAction={() => {
            setDeleted(undefined);
            act(deleted.source.restore(services, deleted.entry.id));
          }}
          onDismiss={() => setDeleted(undefined)}
        />
      ) : (
        savedOn !== undefined && (
          <Snackbar
            message={savedOn === today ? s.savedToday : s.savedOn(formatDay(savedOn, { month: 'long', day: 'numeric' }))}
            onDismiss={() => navigate(journalDayPath(date), { replace: true, state: null })}
          />
        )
      )}
      <QuickAddSheet open={adding} day={date} onClose={() => setAdding(false)} />
    </div>
  );
}

function DayStep({ date, today, back = false }: { date: LocalDateString; today: LocalDateString; back?: boolean }) {
  const name = dayName(date, today);
  return (
    <Link
      to={journalDayPath(date)}
      aria-label={back ? s.previousDay(name) : s.nextDay(name)}
      className={`${buttonClass('text')} ${back ? 'ms-[-13px]' : 'ms-auto me-[-13px]'}`}
    >
      {back && <Icon name="back" size={20} />}
      {name}
      {!back && <Icon name="chevron-right" size={20} />}
    </Link>
  );
}
