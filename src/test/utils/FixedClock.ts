import type { Clock } from '../../application/ports/clock';

/** Deterministic clock for tests: starts at a fixed instant and only moves when told to. */
export class FixedClock implements Clock {
  private current: number;
  private zone: string;

  constructor(start: string | Date = '2026-10-24T13:05:00.000Z', tz = 'America/Chicago') {
    this.current = new Date(start).getTime();
    this.zone = tz;
  }

  now(): Date {
    return new Date(this.current);
  }

  tz(): string {
    return this.zone;
  }

  /** Moves the clock forward by `ms` milliseconds (negative values move it back). */
  advance(ms: number): void {
    this.current += ms;
  }

  /** Jumps to an absolute instant. */
  set(instant: string | Date): void {
    this.current = new Date(instant).getTime();
  }

  setTz(tz: string): void {
    this.zone = tz;
  }
}
