// Today's LocalDate in the device zone (ADR-0008): `localDateOf(clock.now(), clock.tz())`, re-read when the lifecycle
// emits `day.rolledOver` (spec 002 AC27, AC29). The event carries only a date, never health data.
import { useEffect, useState } from 'react';
import { useServices } from '../../app/providers';
import { localDateOf } from '../../domain/dates/local-date';
import type { LocalDateString } from '../../domain/schemas/common';

export function useToday(): LocalDateString {
  const { clock, events } = useServices();
  const [today, setToday] = useState(() => localDateOf(clock.now(), clock.tz()));
  useEffect(() => {
    return events.on('day.rolledOver', () => setToday(localDateOf(clock.now(), clock.tz())));
  }, [clock, events]);
  return today;
}
