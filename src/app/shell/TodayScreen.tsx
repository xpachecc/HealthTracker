import type { ComponentType } from 'react';
import { useToday } from '../../features/_shared';
import { EmptyState } from '../../ui/EmptyState';
import { useEnabledModules } from '../providers';
import { appStrings } from '../strings';
import { headingClass, listCardClass } from '../../ui/classes';
import { MovedNote } from '../pwa/MovedNote';
import { ScreenHeading } from './ScreenHeading';

/** Components contributed by enabled modules to a Today slot, in order. */
function useTodaySlot(slot: string): { id: string; Component: ComponentType }[] {
  return useEnabledModules()
    .flatMap((module) => module.todayContributions ?? [])
    .filter((contribution) => contribution.slot === slot && contribution.component !== undefined)
    .sort((a, b) => a.order - b.order)
    .map((contribution) => ({ id: contribution.id, Component: contribution.component as ComponentType }));
}

/** `/today` shell: header slot (date; day counters from 002), card slots, timeline slot, empty state. */
export function TodayScreen() {
  // Same source as the day counters, so the date line also moves on `day.rolledOver` (review 002 #3).
  const today = useToday();
  const header = useTodaySlot('today-header');
  const cards = useTodaySlot('today-cards');
  const entries = useTodaySlot('today-entries');
  const timeline = useTodaySlot('today-timeline');
  const [year, month, day] = today.split('-').map(Number) as [number, number, number];
  // A LocalDate formatted as a calendar date (UTC midnight + UTC zone: no shift, ADR-0008).
  const date = new Intl.DateTimeFormat(undefined, {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(new Date(Date.UTC(year, month - 1, day)));
  return (
    <>
      <ScreenHeading name={appStrings.screens.today} subtitle={date} />
      <MovedNote place="today" />
      <div data-slot="today-header" className={`${listCardClass} relative mb-4 empty:hidden`}>
        {header.map(({ id, Component }) => (
          <Component key={id} />
        ))}
      </div>
      <section
        data-slot="today-cards"
        aria-label="Today cards"
        hidden={cards.length === 0}
        className="flex flex-col gap-4"
      >
        {cards.map(({ id, Component }) => (
          <Component key={id} />
        ))}
      </section>
      <section data-slot="today-timeline" className="mt-6 flex flex-col gap-2">
        <div className="flex min-h-target flex-wrap items-center justify-between gap-x-2">
          <h2 className={headingClass}>{appStrings.today.entries}</h2>
          {entries.map(({ id, Component }) => (
            <Component key={id} />
          ))}
        </div>
        {/* Modules render their own rows (and the calm empty line when they have none); none contributed → empty state. */}
        {timeline.length === 0 ? (
          <EmptyState message={appStrings.today.empty} />
        ) : (
          <div className={`${listCardClass} [&>section+section]:border-t [&>section+section]:border-border`}>
            {timeline.map(({ id, Component }) => (
              <Component key={id} />
            ))}
          </div>
        )}
      </section>
    </>
  );
}
