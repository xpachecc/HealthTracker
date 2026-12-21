// Check-in route (spec 006 B3, AC1, AC30–AC32; UX §4.2): `/log/checkin/:date`, ISO date only — the URL never carries
// entry content. A future or invalid date redirects to today's check-in (no row is created); any valid past date is
// accepted. The route's date is authoritative: a form left open across midnight keeps editing that date (AC32).
// The route contribution is registered by the `daily-health` module (index.ts → app/modules.ts).
import type { ReactNode } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useServices } from '../../app/providers';
import type { RouteContribution } from '../../application/modules/types';
import { resolveCheckInDate } from '../../domain/dates/checkin-date';
import type { LocalDateString } from '../../domain/schemas/common';

export const CHECKIN_ROUTE = '/log/checkin/:date';
/** Without a date: redirects to today's check-in (used by the Quick-add tile). */
export const CHECKIN_TODAY_ROUTE = '/log/checkin';

/** `/log/checkin/<date>`. */
export function checkInPath(date: LocalDateString): string {
  return `/log/checkin/${date}`;
}

/** Resolves `:date`; renders `children(date)` for a valid date, else redirects to today's check-in. */
export function CheckInRoute({ children }: { children: (date: LocalDateString) => ReactNode }) {
  const { clock } = useServices();
  const { date: param } = useParams();
  const resolved = resolveCheckInDate(param, clock);
  if (resolved.redirect) return <Navigate to={checkInPath(resolved.date)} replace />;
  return <>{children(resolved.date)}</>;
}

/** Contributed by the `daily-health` module. */
const loadCheckInScreen: RouteContribution['load'] = async () => ({
  default: (await import('./components/CheckInForm')).CheckInScreen,
});

export const dailyHealthRoutes: RouteContribution[] = [
  { path: CHECKIN_ROUTE, fullScreen: true, load: loadCheckInScreen },
  { path: CHECKIN_TODAY_ROUTE, fullScreen: true, load: loadCheckInScreen },
];
