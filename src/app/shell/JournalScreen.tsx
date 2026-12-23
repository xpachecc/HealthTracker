// `/journal` and `/journal/:date`. No spec owns the Journal day list yet (master plan spec gap, accepted default:
// "Plans add minimal row contributions only"), so `/journal/:date` only renders the enabled modules'
// `journalContributions` for that date — day content (`journal-day`) and an "Add entry for this day" group
// (`journal-add`). Anything else shows the empty state.
import type { ComponentType } from 'react';
import { useParams } from 'react-router-dom';
import { isValidLocalDate, type LocalDateString } from '../../domain/schemas/common';
import { EmptyState } from '../../ui/EmptyState';
import { useEnabledModules } from '../providers';
import { appStrings } from '../strings';
import { ScreenHeading } from './ScreenHeading';
import { chipRowClass, labelClass, metaClass, sectionClass } from '../../ui/classes';

type DayComponent = ComponentType<{ date: LocalDateString }>;

function useJournalSlot(slot: 'journal-day' | 'journal-add'): { id: string; Component: DayComponent }[] {
  return useEnabledModules()
    .flatMap((module) => module.journalContributions ?? [])
    .filter((contribution) => contribution.slot === slot)
    .sort((a, b) => a.order - b.order)
    .map((contribution) => ({ id: contribution.id, Component: contribution.component as DayComponent }));
}

export function JournalScreen() {
  const { date } = useParams();
  const day = useJournalSlot('journal-day');
  const add = useJournalSlot('journal-add');
  if (date === undefined || !isValidLocalDate(date)) {
    return (
      <>
        <ScreenHeading name={appStrings.screens.journal} />
        <EmptyState message={appStrings.journal.empty} />
      </>
    );
  }
  const [year, month, dayOfMonth] = date.split('-').map(Number) as [number, number, number];
  // A LocalDate formatted as a calendar date (UTC midnight + UTC zone: no shift, ADR-0008).
  const heading = new Intl.DateTimeFormat(undefined, {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(new Date(Date.UTC(year, month - 1, dayOfMonth)));
  return (
    <>
      <ScreenHeading name={appStrings.screens.journal} />
      <p className={`${metaClass} mb-4`}>{heading}</p>
      {day.map(({ id, Component }) => (
        <Component key={id} date={date} />
      ))}
      {add.length > 0 && (
        <section aria-labelledby="journal-add-heading" className={sectionClass}>
          <h2 id="journal-add-heading" className={labelClass}>
            {appStrings.journal.addForDay}
          </h2>
          <div className={chipRowClass}>
            {add.map(({ id, Component }) => (
              <Component key={id} date={date} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
