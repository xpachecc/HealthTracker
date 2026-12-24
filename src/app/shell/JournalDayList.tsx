// `/journal` (spec 016 FR-1 to FR-5): the days with entries, newest first, each with what was logged. What a day shows
// comes from the enabled modules' `journalSources`, so this screen knows no feature.
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { JournalSource } from '../../application/modules/types';
import { mergeDays } from '../../domain/journal/day-list';
import { isValidLocalDate, type LocalDateString } from '../../domain/schemas/common';
import { journalDayPath, useToday } from '../../features/_shared';
import { EmptyState } from '../../ui/EmptyState';
import { Icon, isIconName } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import {
  buttonClass,
  fieldClass,
  fieldErrorClass,
  fieldGroupClass,
  headingClass,
  labelClass,
  listCardClass,
  metaClass,
} from '../../ui/classes';
import { useEnabledModules, useServices } from '../providers';
import { appStrings } from '../strings';
import { JournalLoadError } from './JournalLoadError';
import { QuickAddSheet } from './QuickAddSheet';
import { ScreenHeading } from './ScreenHeading';
import { dayName } from './journal-day-name';

const PAGE = 30;
const s = appStrings.journal;

interface DayRow {
  date: LocalDateString;
  label?: string;
  counts: string[];
  marks: { icon: string; text: string }[];
}

type DayList = Exclude<ReturnType<typeof useDays>, undefined | 'failed'>;

function useDays(limit: number, attempt: number) {
  const { repos, clock } = useServices();
  const today = useToday();
  const sources: JournalSource[] = useEnabledModules()
    .flatMap((module) => module.journalSources ?? [])
    .sort((a, b) => a.order - b.order);
  const key = sources.map((source) => source.id).join(',');
  return useLiveQuery(async () => {
    try {
      const ctx = { repos, clock };
      const found = await Promise.all(sources.map((source) => source.dates(ctx, limit + 1)));
      const page = mergeDays(found, today, limit);
      const rows = await Promise.all(
        page.dates.map(async (date): Promise<DayRow> => {
          const [counts, marks, labels] = await Promise.all([
            Promise.all(sources.map(async (source) => (await source.counts?.(ctx, date)) ?? [])),
            Promise.all(sources.map((source) => source.mark?.(ctx, date))),
            Promise.all(sources.map((source) => source.label?.(ctx, date))),
          ]);
          return {
            date,
            label: labels.find((label) => label !== undefined),
            counts: counts.flat(),
            marks: marks.filter((mark) => mark !== undefined),
          };
        }),
      );
      return { today, rows, more: page.more, logged: sources.some((source, i) => !source.background && found[i]?.length) };
    } catch {
      return 'failed' as const;
    }
    // `key` stands for `sources`, which is a new array on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repos, clock, today, limit, key, attempt]);
}

export function JournalDayList() {
  const [limit, setLimit] = useState(PAGE);
  const [attempt, setAttempt] = useState(0);
  const days = useDays(limit, attempt);
  // The heading holds the focus, so it stays in place while the days load.
  return (
    <>
      <ScreenHeading name={appStrings.screens.journal} />
      {days === 'failed' ? (
        <JournalLoadError onRetry={() => setAttempt(attempt + 1)} />
      ) : (
        days && <Days days={days} onEarlier={() => setLimit(limit + PAGE)} />
      )}
    </>
  );
}

function Days({ days, onEarlier }: { days: DayList; onEarlier(): void }) {
  const [picking, setPicking] = useState(false);
  const [adding, setAdding] = useState(false);
  const another = (
    <button type="button" className={`${buttonClass('text')} me-[-13px]`} onClick={() => setPicking(true)}>
      <Icon name="calendar" size={20} />
      {s.anotherDay}
    </button>
  );
  return (
    <>
      {days.logged ? (
        <section aria-labelledby="journal-days" className="flex flex-col gap-3">
          <div className="flex min-h-target flex-wrap items-center justify-between gap-x-2">
            <h2 id="journal-days" className={headingClass}>
              {s.days}
            </h2>
            {another}
          </div>
          <ul className={listCardClass}>
            {days.rows.map((row) => (
              <li key={row.date} className="[&:last-child>a]:border-b-0">
                <DayLink row={row} today={days.today} />
              </li>
            ))}
          </ul>
          {days.more && (
            <button type="button" className={buttonClass('secondary')} onClick={onEarlier}>
              {s.earlier}
            </button>
          )}
        </section>
      ) : (
        <EmptyState
          icon="journal"
          message={s.empty}
          action={
            <>
              <button type="button" className={`${buttonClass('primary')} w-auto`} onClick={() => setAdding(true)}>
                {s.addFirst}
              </button>
              {another}
            </>
          }
        />
      )}
      <DayPicker open={picking} today={days.today} onClose={() => setPicking(false)} />
      <QuickAddSheet open={adding} onClose={() => setAdding(false)} />
    </>
  );
}

/** Read between the parts of a row, so it sounds like one sentence while its name stays what is shown. */
const Comma = () => <span className="sr-only">, </span>;

function DayLink({ row, today }: { row: DayRow; today: LocalDateString }) {
  const name = dayName(row.date, today);
  const line = row.counts.join(' · ');
  return (
    <Link to={journalDayPath(row.date)} className="c-list-row">
      <span className="flex min-w-0 flex-1 flex-col gap-1 wrap-anywhere">
        <span className="flex flex-wrap items-baseline justify-between gap-x-2">
          <span className={labelClass}>{name}</span>
          {row.label && (
            <span className={metaClass}>
              <Comma />
              {row.label}
            </span>
          )}
        </span>
        {line && (
          <span>
            <Comma />
            {line}
          </span>
        )}
        {row.marks.map((mark) => (
          <span key={mark.text} className={`${metaClass} flex items-center gap-1.5`}>
            {isIconName(mark.icon) && <Icon name={mark.icon} size={18} />}
            <Comma />
            {mark.text}
          </span>
        ))}
      </span>
      <span className="text-muted-foreground">
        <Icon name="chevron-right" />
      </span>
    </Link>
  );
}

/** "Another day" (FR-4): any day up to today, with or without entries. */
function DayPicker({ open, today, onClose }: { open: boolean; today: LocalDateString; onClose(): void }) {
  const navigate = useNavigate();
  const [value, setValue] = useState<string>(today);
  const [invalid, setInvalid] = useState(false);
  const go = () => {
    if (isValidLocalDate(value) && value <= today) navigate(journalDayPath(value));
    else setInvalid(true);
  };
  return (
    <Sheet open={open} title={s.chooseDay} closeLabel={s.close} onClose={onClose}>
      <div className={fieldGroupClass}>
        <input
          type="date"
          aria-label={s.chooseDay}
          aria-invalid={invalid}
          aria-describedby={invalid ? 'journal-day-error' : undefined}
          className={fieldClass}
          max={today}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setInvalid(false);
          }}
        />
        {invalid && (
          <p id="journal-day-error" className={fieldErrorClass} role="alert">
            {s.notAfterToday}
          </p>
        )}
      </div>
      <button type="button" className={buttonClass('primary')} onClick={go}>
        {s.openDay}
      </button>
    </Sheet>
  );
}
