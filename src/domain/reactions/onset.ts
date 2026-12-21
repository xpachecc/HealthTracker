// Onset and duration (spec 005 B3, AC18, AC19). Pure. Onset is display data only (correlation uses instants,
// ADR-0009); it is computed from the most recent selected meal with instant arithmetic, so DST changes never skew it.
import { REACTION_LIMITS } from '../schemas/reaction';

const MINUTE_MS = 60_000;

/** Whole minutes from `from` to `to` (instant difference, rounded). */
function minutesBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / MINUTE_MS);
}

/**
 * `round((observedAt − eatenAt) / 1 min)` from the most recent of the selected meals (AC18). Undefined when no meal is
 * selected (not food-related) or the value falls outside 0–10,080 minutes (DATA_MODEL §3.7).
 */
export function onsetFromMeals(observedAt: string, meals: readonly { eatenAt: string }[]): number | undefined {
  if (meals.length === 0) return undefined;
  const latest = Math.max(...meals.map((meal) => Date.parse(meal.eatenAt)));
  const minutes = Math.round((Date.parse(observedAt) - latest) / MINUTE_MS);
  return minutes >= 0 && minutes <= REACTION_LIMITS.minutesMax ? minutes : undefined;
}

/** "45 min" · "1 h" · "1 h 15 min" (hours are not rolled into days). */
export function formatMinutes(minutes: number): string {
  const whole = Math.max(0, Math.round(minutes));
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/** Suggestion-card label "1 h 15 min ago": time from the meal to `observedAt` (instant difference, never negative). */
export function relativeAgoLabel(eatenAt: string, observedAt: string): string {
  return `${formatMinutes(minutesBetween(eatenAt, observedAt))} ago`;
}

/** "How long?" chips (AC19) with the representative minutes stored for each; Still going stores nothing. */
export const DURATION_BUCKETS = [
  { code: 'still_going', label: 'Still going', minutes: undefined },
  { code: 'under_30', label: '<30 min', minutes: 15 },
  { code: 'from_30_to_60', label: '30–60 min', minutes: 45 },
  { code: 'from_1_to_3_h', label: '1–3 h', minutes: 120 },
  { code: 'over_3_h', label: '3 h+', minutes: 180 },
] as const;
export type DurationBucket = (typeof DURATION_BUCKETS)[number];
export type DurationBucketCode = DurationBucket['code'];

/** Minutes stored for a chip; Custom chips store the typed minutes (0–10,080) directly. */
export function durationMinutesFor(code: DurationBucketCode): number | undefined {
  return DURATION_BUCKETS.find((bucket) => bucket.code === code)?.minutes;
}

/** The chip whose stored value equals `minutes` (absent → Still going); undefined for a custom value. */
export function durationBucketOf(minutes: number | undefined): DurationBucket | undefined {
  return DURATION_BUCKETS.find((bucket) => bucket.minutes === minutes);
}

/** Detail label (B3): the chip label when the value equals a representative, else "about N min". */
export function bucketLabel(minutes: number | undefined): string {
  const bucket = durationBucketOf(minutes);
  if (bucket !== undefined) return bucket.label;
  return `about ${minutes ?? 0} min`;
}
