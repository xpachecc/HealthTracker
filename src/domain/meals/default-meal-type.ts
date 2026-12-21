// Default meal type from the local time of `eatenAt` (spec 004 §B1, UX F3). Pure. Drink mode and "touched" handling
// live in the form; this only maps a time of day to a type.
import type { MealType } from '../schemas/meal';

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Boundaries in minutes after local midnight; each entry starts its type. 21:00–04:59 is a snack. */
const TABLE: readonly { from: number; type: MealType }[] = [
  { from: 0, type: 'snack' },
  { from: 5 * 60, type: 'breakfast' },
  { from: 10 * 60 + 30, type: 'lunch' },
  { from: 14 * 60 + 30, type: 'snack' },
  { from: 17 * 60, type: 'dinner' },
  { from: 21 * 60, type: 'snack' },
];

/**
 * `localTime` is the 24-hour local time `HH:mm`: 05:00–10:29 breakfast · 10:30–14:29 lunch · 14:30–16:59 snack ·
 * 17:00–20:59 dinner · 21:00–04:59 snack.
 */
export function defaultMealType(localTime: string): MealType {
  const match = TIME.exec(localTime);
  if (!match) throw new RangeError('Expected a local time HH:mm');
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  let type: MealType = 'snack';
  for (const row of TABLE) if (minutes >= row.from) type = row.type;
  return type;
}
