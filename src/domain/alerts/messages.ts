// Reviewed note wording for rule alerts (spec 004 §B8/§B9, ADR-0013). Copy rules UX §9 apply: no advisory or judgement
// words (checked by `npm run lint:copy` and messages.test.ts). Stored `message` = rendered text without the inline
// suffix; the inline note before save adds it.
import type { ConstraintList } from '../reference/constraint-suggestions';
import { CONSTRAINT_LIST_ORDER, type ConstraintMatch } from './constraint-match';
import type { RedFlagMessageKey } from './red-flag-rules';

export const ALERT_MESSAGE_KEYS = ['stage.not_typical', 'stage.npo', 'constraint.match'] as const;
export type AlertMessageKey = (typeof ALERT_MESSAGE_KEYS)[number];

export const INLINE_SUFFIX = " You can still save — it's kept as a note.";

/** `Alert.message` limit (DATA_MODEL §3.12). */
export const STORED_MESSAGE_MAX = 600;

/**
 * Stored form of a rendered note: text longer than 600 chars is cut to 599 chars plus "…" (user decision 2026-10-25,
 * Q-004-9: trim when the alert is created).
 */
export function toStoredMessage(text: string): string {
  return text.length <= STORED_MESSAGE_MAX ? text : `${text.slice(0, STORED_MESSAGE_MAX - 1).trimEnd()}…`;
}

/** At most this many constraints are named per list, then "and others". */
export const MAX_NAMED_CONSTRAINTS = 3;

const LIST_SENTENCE: Readonly<Record<ConstraintList, (names: string) => string>> = {
  allergies: (names) => `You listed ${names} as an allergy.`,
  intolerances: (names) => `You listed ${names} as an intolerance.`,
  preferences: (names) => `You listed ${names} as a preference.`,
};

/** "a" · "a and b" · "a, b and c" · "a, b, c and others" (max 3 named). */
export function joinConstraintNames(names: readonly string[]): string {
  if (names.length > MAX_NAMED_CONSTRAINTS) return `${names.slice(0, MAX_NAMED_CONSTRAINTS).join(', ')} and others`;
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1] ?? ''}`;
}

/**
 * `messageParams` for a `constraint.match` alert: `constraints` = every matched entry joined with ", " (in list
 * order), plus one already-joined phrase per matched list (`allergies` / `intolerances` / `preferences`).
 */
export function constraintMessageParams(matches: readonly ConstraintMatch[]): Record<string, string> {
  const params: Record<string, string> = { constraints: matches.flatMap((m) => m.constraints).join(', ') };
  for (const match of matches) params[match.list] = joinConstraintNames(match.constraints);
  return params;
}

function param(params: Readonly<Record<string, string>>, name: string): string {
  const value = params[name];
  if (value === undefined) throw new RangeError(`Missing message param ${name}`);
  return value;
}

function render(key: AlertMessageKey, params: Readonly<Record<string, string>>): string {
  switch (key) {
    case 'stage.not_typical':
      return `Not typical for the ${param(params, 'stageName')} stage. ${param(params, 'foodName')} is usually introduced at ${param(params, 'earliestStageName')}.`;
    case 'stage.npo':
      return 'Not typical for the NPO (nothing by mouth) stage.';
    case 'constraint.match': {
      const sentences = CONSTRAINT_LIST_ORDER.flatMap((list) => {
        const names = params[list];
        return names === undefined ? [] : [LIST_SENTENCE[list](names)];
      });
      if (sentences.length === 0) throw new RangeError('constraint.match needs at least one list param');
      return sentences.join(' ');
    }
  }
}

/** Renders a reviewed message; `inline` adds " You can still save — it's kept as a note." (before save only). */
export function renderAlertMessage(
  key: AlertMessageKey,
  params: Readonly<Record<string, string>>,
  { inline = false }: { inline?: boolean } = {},
): string {
  const text = render(key, params);
  return inline ? `${text}${INLINE_SUFFIX}` : text;
}

/** Stored temperature unit code (`c` | `f`, as entered) → symbol in the note. */
function temperatureUnitSymbol(unit: string): string {
  if (unit === 'c') return '°C';
  if (unit === 'f') return '°F';
  throw new RangeError(`Unknown temperature unit ${unit}`);
}

/**
 * Red-flag care notes (spec 005 B7, final v1 wording D17; spec 006 adds the temperature variant). One short static
 * line per rule: "Noted: <logged fact>. Consider mentioning it to your care team." No heading, no exclamation marks,
 * no instructions, no diagnosis, never AI. Care-team contacts are shown live on the alert detail, never in this text.
 */
const RED_FLAG_TEMPLATES: Readonly<Record<RedFlagMessageKey, (params: Readonly<Record<string, string>>) => string>> = {
  'redflag.bleeding': () => 'Noted: bleeding. Consider mentioning it to your care team.',
  'redflag.severe_pain': (params) =>
    `Noted: ${param(params, 'symptom')} at ${param(params, 'severity')}/10. Consider mentioning it to your care team.`,
  'redflag.fever.symptom': () => 'Noted: fever. Consider mentioning it to your care team.',
  'redflag.vomiting_repeated': (params) =>
    `Noted: vomiting ${param(params, 'count')} times in 24 hours. Consider mentioning it to your care team.`,
  'redflag.fever.temperature': (params) =>
    `Noted: temperature ${param(params, 'value')} ${temperatureUnitSymbol(param(params, 'unit'))}. Consider mentioning it to your care team.`,
  'redflag.severe_pain.checkin': (params) =>
    `Noted: pain at ${param(params, 'severity')}/10. Consider mentioning it to your care team.`,
  'redflag.no_bm_gas': (params) =>
    `Noted: no bowel movement or gas for ${param(params, 'days')} days. Consider mentioning it to your care team.`,
  'redflag.no_output_gas': () => 'Noted: no ostomy output or gas today. Consider mentioning it to your care team.',
};

/** Renders a red-flag note; the stored `Alert.message` is this text (no inline suffix). */
export function renderRedFlagMessage(key: RedFlagMessageKey, params: Readonly<Record<string, string>>): string {
  return RED_FLAG_TEMPLATES[key](params);
}
