// Red-flag rules for reactions (spec 005 B6, AC23–AC26, AC31, AC32; ADR-0005: static only, never AI). Pure. Evaluated
// synchronously by ReactionService (ADR-0010); check-in rules (spec 006) reuse the rule ids, dedup keys, recency and
// ordering helpers exported here. Thresholds live only in `red-flag-thresholds.ts`.
import { calendarDaysBetween } from '../dates/day-diff';
import { VOMITING_CODE } from '../reference/symptoms';
import type { LocalDateString } from '../schemas/common';
import type { DailyHealth } from '../schemas/daily-health';
import type { Reaction } from '../schemas/reaction';
import { RED_FLAG_RECENT_HOURS, RED_FLAG_THRESHOLDS } from './red-flag-thresholds';

const HOUR_MS = 3_600_000;

/** Rule ids in notice order (AC32): bleeding, severe pain, fever, vomiting; then the check-in-only rule (spec 006). */
export const RED_FLAG_RULE_IDS = [
  'redflag.bleeding',
  'redflag.severe_pain',
  'redflag.fever',
  'redflag.vomiting_repeated',
  'redflag.no_bm_gas',
] as const;
export type RedFlagRuleId = (typeof RED_FLAG_RULE_IDS)[number];

/** Message keys rendered by `messages.ts` (spec 005 B7 reaction rules; spec 006 B5 check-in rules). */
export const RED_FLAG_MESSAGE_KEYS = {
  bleeding: 'redflag.bleeding',
  severePain: 'redflag.severe_pain',
  feverSymptom: 'redflag.fever.symptom',
  vomitingRepeated: 'redflag.vomiting_repeated',
  feverTemperature: 'redflag.fever.temperature',
  severePainCheckin: 'redflag.severe_pain.checkin',
  noBmGas: 'redflag.no_bm_gas',
  noOutputGas: 'redflag.no_output_gas',
} as const;
export type RedFlagMessageKey = (typeof RED_FLAG_MESSAGE_KEYS)[keyof typeof RED_FLAG_MESSAGE_KEYS];

const BLEEDING_CODE = 'pain_site.bleeding';
const FEVER_CODE = 'systemic.fever';

/**
 * Names of built-in pain-group symptoms inside the `redflag.severe_pain` message (reviewed wording, ADR-0013): the chip
 * labels of `features/reactions/strings.ts` in lower case, e.g. "Noted: belly pain at 8/10. …" (user decision
 * 2026-10-26; checked by red-flag-rules.test.ts). Custom symptoms keep the user's exact name. Bleeding has its own rule.
 */
export const SEVERE_PAIN_SYMPTOM_NAMES: Readonly<Record<string, string>> = {
  'pain_site.abdominal_pain': 'belly pain',
  'pain_site.incision_pain': 'incision pain',
};

export interface RedFlagHit {
  ruleId: RedFlagRuleId;
  messageKey: RedFlagMessageKey;
  params: Record<string, string>;
  relatedType: 'reaction' | 'daily_health' | 'day';
  relatedId: string;
  localDate: string;
  dedupKey: string;
}

export interface ReactionRedFlagContext {
  /** Live members of the entry just saved (shared `observedAt`/`localDate`). */
  saved: readonly Reaction[];
  /** Reactions observed in the 24 h before the saved entry (may include deleted rows and the saved ids). */
  recentVomiting: readonly Reaction[];
  now: Date;
  /** Names of custom symptoms referenced by `saved` (`custom:<id>`), for the severe-pain message. */
  customSymptoms?: readonly { id: string; name: string }[];
}

/** `<ruleId>:<localDate>` — at most one live Alert per rule and local day across reactions and check-ins. */
export function redFlagDedupKey(ruleId: RedFlagRuleId, localDate: string): string {
  return `${ruleId}:${localDate}`;
}

/** `localDate` part of a red-flag `dedupKey` (`<ruleId>:<localDate>`), or undefined for other keys. */
export function localDateOfRedFlagKey(dedupKey: string): string | undefined {
  const match = /^redflag\.[a-z_]+:(\d{4}-\d{2}-\d{2})$/.exec(dedupKey);
  return match?.[1];
}

/**
 * Re-homing (spec 005 B6, user decision 2026-10-26; shared with 006): when the entry an alert relates to leaves the
 * day (deleted, removed from its group) or no longer meets the rule after an edit, the day's rule is re-checked. Given
 * the rule hits of each remaining live entry of that day, in the order to prefer (oldest first), this returns the first
 * hit carrying the alert's `dedupKey` — the entry the alert moves to — or undefined when none still qualifies.
 */
export function findRehomeHit(
  dedupKey: string,
  candidates: readonly { entryId: string; hits: readonly RedFlagHit[] }[],
): RedFlagHit | undefined {
  for (const candidate of candidates) {
    const hit = candidate.hits.find((h) => h.dedupKey === dedupKey);
    if (hit !== undefined) return hit;
  }
  return undefined;
}

/** Recency guard (AC31): only instants at or after `now − 48 h` are evaluated. */
export function isRecentForRedFlags(observedAt: string, now: Date): boolean {
  return Date.parse(observedAt) >= now.getTime() - RED_FLAG_RECENT_HOURS * HOUR_MS;
}

/** Sorts hits into notice order (AC32). */
export function sortRedFlagHits<T extends Pick<RedFlagHit, 'ruleId'>>(hits: readonly T[]): T[] {
  return [...hits].sort((a, b) => RED_FLAG_RULE_IDS.indexOf(a.ruleId) - RED_FLAG_RULE_IDS.indexOf(b.ruleId));
}

function hit(
  ruleId: RedFlagRuleId,
  messageKey: RedFlagMessageKey,
  reaction: Reaction,
  params: Record<string, string> = {},
): RedFlagHit {
  return {
    ruleId,
    messageKey,
    params,
    relatedType: 'reaction',
    relatedId: reaction.id,
    localDate: reaction.localDate,
    dedupKey: redFlagDedupKey(ruleId, reaction.localDate),
  };
}

function severePainName(reaction: Reaction, ctx: ReactionRedFlagContext): string {
  const builtIn = SEVERE_PAIN_SYMPTOM_NAMES[reaction.symptomCode];
  if (builtIn !== undefined) return builtIn;
  const id = reaction.symptomCode.slice('custom:'.length);
  const custom = ctx.customSymptoms?.find((symptom) => symptom.id === id);
  if (custom === undefined) throw new RangeError('Missing custom symptom name for a severe-pain red flag');
  return custom.name;
}

function vomitingTotal(saved: Reaction, ctx: ReactionRedFlagContext): number {
  const end = Date.parse(saved.observedAt);
  const start = end - RED_FLAG_THRESHOLDS.vomitingWindowHours * HOUR_MS;
  const byId = new Map<string, Reaction>();
  for (const reaction of ctx.recentVomiting) byId.set(reaction.id, reaction);
  for (const reaction of ctx.saved) byId.set(reaction.id, reaction);
  let total = 0;
  for (const reaction of byId.values()) {
    if (reaction.deletedAt !== undefined || reaction.symptomCode !== VOMITING_CODE) continue;
    const at = Date.parse(reaction.observedAt);
    if (at > start && at <= end) total += reaction.vomitCount ?? 1;
  }
  return total;
}

/**
 * B6 reaction rules over the just-saved entry; returns at most one hit per rule, in notice order. Members observed
 * before `now − 48 h` are skipped. Dedup against existing Alerts is the service's job (`dedupKey`).
 */
export function evaluateReactionRedFlags(ctx: ReactionRedFlagContext): RedFlagHit[] {
  const members = ctx.saved.filter((r) => r.deletedAt === undefined && isRecentForRedFlags(r.observedAt, ctx.now));
  const hits: RedFlagHit[] = [];

  const bleeding = members.find((r) => r.symptomCode === BLEEDING_CODE);
  if (bleeding !== undefined) hits.push(hit('redflag.bleeding', RED_FLAG_MESSAGE_KEYS.bleeding, bleeding));

  const severe = members
    .filter(
      (r) =>
        r.symptomGroup === 'pain_site' &&
        r.symptomCode !== BLEEDING_CODE &&
        r.severity >= RED_FLAG_THRESHOLDS.severePain,
    )
    .reduce<Reaction | undefined>((top, r) => (top === undefined || r.severity > top.severity ? r : top), undefined);
  if (severe !== undefined) {
    hits.push(
      hit('redflag.severe_pain', RED_FLAG_MESSAGE_KEYS.severePain, severe, {
        symptom: severePainName(severe, ctx),
        severity: String(severe.severity),
      }),
    );
  }

  const fever = members.find((r) => r.symptomCode === FEVER_CODE);
  if (fever !== undefined) hits.push(hit('redflag.fever', RED_FLAG_MESSAGE_KEYS.feverSymptom, fever));

  const vomiting = members.find((r) => r.symptomCode === VOMITING_CODE);
  if (vomiting !== undefined) {
    const count = vomitingTotal(vomiting, ctx);
    if (count >= RED_FLAG_THRESHOLDS.vomitingCount) {
      hits.push(
        hit('redflag.vomiting_repeated', RED_FLAG_MESSAGE_KEYS.vomitingRepeated, vomiting, { count: String(count) }),
      );
    }
  }

  return sortRedFlagHits(hits);
}

// ---------------------------------------------------------------------------------------------------------------------
// Check-in rules (spec 006 B5, AC22–AC26, AC28). Absence is never evidence: a missing row or a missing field never
// satisfies a condition. Day membership is by `localDate` only, so DST changes and travel never shift a run.

/** The DailyHealth fields the check-in rules read. */
export type CheckInRedFlagRow = Pick<
  DailyHealth,
  'id' | 'localDate' | 'deletedAt' | 'pain' | 'temperature' | 'bmCount' | 'gasPassed' | 'ostomyOutput'
>;

/** Optional modules enabled now (registry); if both are on, either no-BM/gas condition can fire. */
export interface CheckInRedFlagModules {
  bowel: boolean;
  ostomy: boolean;
}

export interface CheckInRedFlagContext {
  /** DailyHealth rows covering at least [date − N + 1, date] (tombstones are ignored). */
  rows: readonly CheckInRedFlagRow[];
  /** The local date D being evaluated. */
  date: LocalDateString;
  /** Today's local date (`clock` + tz, spec 006 B3). */
  today: LocalDateString;
  modules: CheckInRedFlagModules;
}

/** Recency guard for check-ins (AC28): only `localDate ≥ today − 2` is evaluated. */
export const CHECKIN_RECENT_DAYS = 2;

/** `date` shifted by `days` calendar days (pure; no time zone involved). */
function addDays(date: LocalDateString, days: number): LocalDateString {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** AC28: true when `date ≥ today − 2`. */
export function isRecentCheckInDate(date: LocalDateString, today: LocalDateString): boolean {
  return calendarDaysBetween(date, today) <= CHECKIN_RECENT_DAYS;
}

/** Days a no-BM/gas run must last: bowel N = 3, ostomy N = 1 (D17). */
function runLength(modules: CheckInRedFlagModules): number {
  return modules.bowel ? RED_FLAG_THRESHOLDS.noBmGasDays : RED_FLAG_THRESHOLDS.noOutputGasDaysOstomy;
}

/**
 * B5: the dates whose evaluation an edit of `editedDate` can change — runs ending in [d, d + N − 1] ∩ [today − 2,
 * today], where N is the longest run rule of the enabled modules (fever and pain only affect d itself). Ascending.
 */
export function datesToReevaluate(
  editedDate: LocalDateString,
  today: LocalDateString,
  modules: CheckInRedFlagModules,
): LocalDateString[] {
  const dates: LocalDateString[] = [];
  for (let offset = 0; offset < runLength(modules); offset += 1) {
    const date = addDays(editedDate, offset);
    if (calendarDaysBetween(date, today) < 0) break;
    if (isRecentCheckInDate(date, today)) dates.push(date);
  }
  return dates;
}

/** Fever (AC22): compared in the stored unit — ≥ 38.0 °C or ≥ 100.4 °F (same as `toCelsius(t) ≥ 38.0` at 0.1 steps). */
function isFever(temperature: CheckInRedFlagRow['temperature']): boolean {
  if (temperature === undefined) return false;
  const threshold = temperature.unit === 'c' ? RED_FLAG_THRESHOLDS.feverC : RED_FLAG_THRESHOLDS.feverF;
  return temperature.value >= threshold;
}

const noBmAndNoGas = (row: CheckInRedFlagRow) => row.bmCount === 0 && row.gasPassed === false;
const noOutputAndNoGas = (row: CheckInRedFlagRow) => row.ostomyOutput?.emptyings === 0 && row.gasPassed === false;

/**
 * First date of the maximal run of consecutive qualifying dates ending at `date`, and its length up to `date`, or
 * undefined when the run is shorter than `n` days.
 */
function qualifyingRun(
  liveByDate: ReadonlyMap<string, CheckInRedFlagRow>,
  date: LocalDateString,
  n: number,
  qualifies: (row: CheckInRedFlagRow) => boolean,
): { start: LocalDateString; days: number } | undefined {
  let days = 0;
  let cursor = date;
  for (;;) {
    const row = liveByDate.get(cursor);
    if (row === undefined || !qualifies(row)) break;
    days += 1;
    cursor = addDays(cursor, -1);
  }
  return days >= n ? { start: addDays(date, -(days - 1)), days } : undefined;
}

/**
 * B5 check-in rules for date D: fever, check-in pain ≥ 8, and no BM/gas (bowel N = 3 consecutive live rows with
 * `bmCount === 0` and `gasPassed === false`; ostomy N = 1 with `emptyings === 0` and `gasPassed === false`), keyed on
 * the first date of the run. Returns nothing for D older than today − 2 or without a live row; at most one hit per
 * `dedupKey`, in notice order. Dedup against existing Alerts is the service's job.
 */
export function evaluateCheckInRedFlags(ctx: CheckInRedFlagContext): RedFlagHit[] {
  if (!isRecentCheckInDate(ctx.date, ctx.today)) return [];
  const liveByDate = new Map<string, CheckInRedFlagRow>();
  for (const row of ctx.rows) {
    if (row.deletedAt === undefined && !liveByDate.has(row.localDate)) liveByDate.set(row.localDate, row);
  }
  const row = liveByDate.get(ctx.date);
  if (row === undefined) return [];

  const hits: RedFlagHit[] = [];
  const checkInHit = (
    ruleId: RedFlagRuleId,
    messageKey: RedFlagMessageKey,
    params: Record<string, string>,
    dedupKey = redFlagDedupKey(ruleId, ctx.date),
  ): RedFlagHit => ({
    ruleId,
    messageKey,
    params,
    relatedType: 'daily_health',
    relatedId: row.id,
    localDate: ctx.date,
    dedupKey,
  });

  if (row.pain !== undefined && row.pain >= RED_FLAG_THRESHOLDS.severePain) {
    hits.push(
      checkInHit('redflag.severe_pain', RED_FLAG_MESSAGE_KEYS.severePainCheckin, { severity: String(row.pain) }),
    );
  }

  if (row.temperature !== undefined && isFever(row.temperature)) {
    hits.push(
      checkInHit('redflag.fever', RED_FLAG_MESSAGE_KEYS.feverTemperature, {
        value: row.temperature.value.toFixed(1),
        unit: row.temperature.unit,
      }),
    );
  }

  const runs: { messageKey: RedFlagMessageKey; n: number; qualifies: (r: CheckInRedFlagRow) => boolean }[] = [];
  if (ctx.modules.bowel) {
    runs.push({
      messageKey: RED_FLAG_MESSAGE_KEYS.noBmGas,
      n: RED_FLAG_THRESHOLDS.noBmGasDays,
      qualifies: noBmAndNoGas,
    });
  }
  if (ctx.modules.ostomy) {
    runs.push({
      messageKey: RED_FLAG_MESSAGE_KEYS.noOutputGas,
      n: RED_FLAG_THRESHOLDS.noOutputGasDaysOstomy,
      qualifies: noOutputAndNoGas,
    });
  }
  for (const rule of runs) {
    const run = qualifyingRun(liveByDate, ctx.date, rule.n, rule.qualifies);
    if (run === undefined) continue;
    const dedupKey = redFlagDedupKey('redflag.no_bm_gas', run.start);
    if (hits.some((h) => h.dedupKey === dedupKey)) continue;
    hits.push(checkInHit('redflag.no_bm_gas', rule.messageKey, { days: String(run.days) }, dedupKey));
  }

  return sortRedFlagHits(hits);
}
