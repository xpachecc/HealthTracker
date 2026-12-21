import type { Clock } from '../application/ports/clock';

/** Browser clock: real time and the device's resolved IANA zone. */
export const systemClock: Clock = {
  now: () => new Date(),
  tz: () => Intl.DateTimeFormat().resolvedOptions().timeZone,
};
