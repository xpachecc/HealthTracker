// Check-in form (spec 006 AC1, AC2, AC4, AC7; UX §6.7): header "Check-in · Oct 24" and "Everything is optional. Saves
// as you go."; sections from the enabled modules' `checkInSections` (Feelings · Sleep · Bowel · Ostomy · Body · Fluids
// · Notes); sections already filled when the form opens are collapsed to their summary and expand on tap; Done
// finishes (red flags + event) and returns to the screen the form was opened from (router state `returnTo`, else
// Today). Every change autosaves through useCheckIn; nothing here touches the database directly.
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useEnabledModules, useServices } from '../../../app/providers';
import { ScreenHeading } from '../../../app/shell/ScreenHeading';
import type { CheckInFinishResult } from '../../../application/daily-health/daily-health-service';
import type { LocalDateString } from '../../../domain/schemas/common';
import { StickySaveBar } from '../../../ui/StickySaveBar';
import { useSettings } from '../../settings';
import { useCheckIn, type CheckInValues } from '../hooks/useCheckIn';
import { homeOf, type EntryDayState } from '../../_shared';
import { CheckInRoute } from '../routes';
import { dailyHealthStrings as s } from '../strings';
import type { CheckInSection, CheckInSummaryContext } from './check-in-section';
import { SectionSummary } from './SectionSummary';
import { cardClass, formClass, headingClass, labelClass, metaClass, noteClass } from '../../../ui/classes';

/** Router state accepted by the check-in route: where Done returns to (a path, never entry content). */
export interface CheckInRouteState {
  returnTo?: string;
}

function returnPathOf(state: unknown): string {
  const { returnTo, day } = (state ?? {}) as CheckInRouteState & EntryDayState;
  // The Add menu of a Journal day gives only the day (spec 016 FR-10).
  return typeof returnTo === 'string' && returnTo.startsWith('/') ? returnTo : homeOf(day);
}

/** "Oct 24" for a LocalDate (UTC midnight + UTC zone: no shift, ADR-0008). */
export function monthDay(date: LocalDateString, locale: string): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', month: 'short', day: 'numeric' }).format(
    new Date(Date.UTC(year, month - 1, day)),
  );
}

/** The enabled modules' check-in sections in order. */
function useCheckInSections(): { id: string; section: CheckInSection }[] {
  return useEnabledModules()
    .flatMap((module) => module.checkInSections ?? [])
    .filter((contribution) => contribution.section !== undefined)
    .sort((a, b) => a.order - b.order)
    .map((contribution) => ({ id: contribution.id, section: contribution.section as CheckInSection }));
}

export interface CheckInFormProps {
  date: LocalDateString;
  /** Receives the result of every finish (Done, leave, hidden). */
  onFinish?(result: CheckInFinishResult): void;
}

export function CheckInForm({ date, onFinish }: CheckInFormProps) {
  const { env } = useServices();
  const navigate = useNavigate();
  const location = useLocation();
  const checkIn = useCheckIn(date, { onFinish });
  const sections = useCheckInSections();
  const settings = useSettings();
  const context: CheckInSummaryContext = { fluidUnit: settings?.units.fluid ?? 'ml' };
  // Sections filled when the form opens start collapsed (AC7); decided once, after the row has loaded.
  const [collapsed, setCollapsed] = useState<Set<string> | undefined>(undefined);
  if (checkIn.loaded && collapsed === undefined) {
    const values: CheckInValues = checkIn.values;
    setCollapsed(
      new Set(sections.filter(({ section }) => section.summary(values, context) !== undefined).map(({ id }) => id)),
    );
  }
  const [finishing, setFinishing] = useState(false);

  if (!checkIn.loaded || collapsed === undefined) return null;

  const done = async () => {
    if (finishing) return;
    setFinishing(true);
    try {
      await checkIn.finish();
    } finally {
      navigate(returnPathOf(location.state), { replace: true });
    }
  };
  const expand = (id: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      next.delete(id);
      return next;
    });

  return (
    <div className={formClass}>
      <ScreenHeading
        name={s.form.title}
        text={s.form.heading(monthDay(date, env.locale))}
        lead={{ onClick: () => void done() }}
      />
      <p className={metaClass}>{s.form.intro}</p>
      {checkIn.saveFailed && (
        <div className={noteClass} role="alert">
          {s.form.saveError}
        </div>
      )}
      {sections.map(({ id, section }) => {
        const summary = section.summary(checkIn.values, context);
        const headingId = `checkin-section-${id}`;
        return (
          <section
            key={id}
            className={`flex flex-col gap-4 ${section.fullWidth && !collapsed.has(id) ? '[&>div+div]:border-t [&>div+div]:border-border [&>div+div]:pt-4' : cardClass}`}
            aria-labelledby={headingId}
          >
            {collapsed.has(id) && summary !== undefined ? (
              <h2 id={headingId} className={labelClass}>
                <SectionSummary heading={section.heading} summary={summary} onExpand={() => expand(id)} />
              </h2>
            ) : (
              <>
                <h2 id={headingId} className={headingClass}>
                  {section.heading}
                </h2>
                <section.Component date={date} values={checkIn.values} set={checkIn.set} />
              </>
            )}
          </section>
        );
      })}
      <StickySaveBar label={s.form.done} onSave={() => void done()} />
    </div>
  );
}

/** `/log/checkin/:date` screen: resolves the date (future/invalid → today) and shows the form for it. */
export function CheckInScreen() {
  return <CheckInRoute>{(date) => <CheckInForm key={date} date={date} />}</CheckInRoute>;
}
