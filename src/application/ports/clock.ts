/** Time source injected everywhere instead of `Date.now()` (ADR-0008). */
export interface Clock {
  /** Current instant. */
  now(): Date;
  /** Current IANA time zone of the device, e.g. `America/Chicago`. */
  tz(): string;
}
