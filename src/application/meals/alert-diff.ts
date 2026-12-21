// Alert diff on meal edit (spec 004 §B9, AC25). Pure. Compares the live rule alerts of a meal with the notes the rules
// produce for the edited meal: same `dedupKey` and same `messageParams` → keep untouched (read status preserved);
// outcome gone or item removed → soft-delete; changed params → soft-delete the old one and create a new `unread` one.
// Alerts that are not rule stage notes (e.g. future AI refinements) are left alone.
import type { Alert } from '../../domain/schemas/alert';
import type { NoteSpec } from './build-notes';

export interface AlertDiff {
  keep: Alert[];
  remove: Alert[];
  create: NoteSpec[];
}

function sameParams(a: Readonly<Record<string, string>> | undefined, b: Readonly<Record<string, string>>): boolean {
  const left = a ?? {};
  const keys = Object.keys(left);
  return keys.length === Object.keys(b).length && keys.every((key) => left[key] === b[key]);
}

export function diffAlerts(existing: readonly Alert[], desired: readonly NoteSpec[]): AlertDiff {
  const diff: AlertDiff = { keep: [], remove: [], create: [] };
  const wanted = new Map(desired.map((note) => [note.dedupKey, note]));
  const matched = new Set<string>();
  for (const alert of existing) {
    if (alert.deletedAt !== undefined || alert.source !== 'rules' || alert.kind !== 'stage_note') continue;
    const note = wanted.get(alert.dedupKey);
    if (note !== undefined && sameParams(alert.messageParams, note.messageParams)) {
      diff.keep.push(alert);
      matched.add(note.dedupKey);
    } else {
      diff.remove.push(alert);
    }
  }
  for (const note of desired) if (!matched.has(note.dedupKey)) diff.create.push(note);
  return diff;
}
