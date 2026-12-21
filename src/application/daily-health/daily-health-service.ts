// DailyHealthService (spec 006 B1/B2, §Technical Design; ARCH §6.2, ADR-0010). `patch` is the form autosave: one
// transaction → find the date's live row (or its tombstone to revive) → field-level merge (`undefined` clears) →
// clear Bristol when bmCount is 0 → validate → no measure left: soft-delete, else upsert. It never evaluates red flags
// and never emits an event. `delete`/`restore` move the row and its Alerts together (same `deletedAt`, one tx); a
// red-flag Alert another live entry of its day still qualifies for moves to that entry instead (spec 005 B6
// re-homing, which 006 applies to check-ins). No health data is ever logged.
import { RedFlagRules } from '../../domain/alerts/red-flag-provider';
import {
  datesToReevaluate,
  evaluateCheckInRedFlags,
  findRehomeHit,
  localDateOfRedFlagKey,
  type CheckInRedFlagModules,
  type RedFlagHit,
} from '../../domain/alerts/red-flag-rules';
import { RED_FLAG_THRESHOLDS } from '../../domain/alerts/red-flag-thresholds';
import { calendarDaysBetween } from '../../domain/dates/day-diff';
import { localDateOf } from '../../domain/dates/local-date';
import { clearBristolWhenNoBm } from '../../domain/daily-health/field-rules';
import type { Alert } from '../../domain/schemas/alert';
import type { LocalDateString } from '../../domain/schemas/common';
import {
  DAILY_HEALTH_MEASURE_KEYS,
  LocalDate,
  hasAnyMeasure,
  type DailyHealth,
  type DailyHealthMeasureKey,
} from '../../domain/schemas';
import type {
  AlertsRepository,
  CustomSymptomsRepository,
  DailyHealthRepository,
  ReactionsRepository,
  UnitOfWork,
} from '../../repositories/types';
import { writeRedFlagHits } from '../alerts/red-flag-writer';
import { checkInHitsAsOf } from './checkin-hits';
import type { DomainEvent } from '../events/domain-events';
import type { EventBus } from '../events/event-bus';
import type { ModuleRegistry } from '../modules/types';
import type { Clock } from '../ports/clock';
import type { IdGenerator } from '../ports/ids';
import { LAST_CHECKIN_EVAL_AT, type MetaStore } from '../ports/meta-keys';

const HOUR_MS = 3_600_000;
const EARLIEST_DATE = '0001-01-01';

/** A form patch: any subset of measures; a key present with `undefined` clears that field. */
export type DailyHealthPatch = { [K in DailyHealthMeasureKey]?: DailyHealth[K] | undefined };

type Measures = Partial<Pick<DailyHealth, DailyHealthMeasureKey>>;

/** The date is after today (B3: future check-ins are refused). */
export class FutureCheckInDateError extends Error {
  override readonly name = 'FutureCheckInDateError';
  constructor() {
    super('Check-ins cannot be for a future date');
  }
}

export interface DailyHealthServiceDeps {
  dailyHealth: DailyHealthRepository;
  alerts: AlertsRepository;
  reactions: ReactionsRepository;
  customSymptoms: CustomSymptomsRepository;
  meta: MetaStore;
  modules: Pick<ModuleRegistry, 'isEnabled'>;
  uow: UnitOfWork;
  events: EventBus<DomainEvent>;
  clock: Clock;
  ids: IdGenerator;
}

const TABLES = ['dailyHealth', 'alerts', 'reactions', 'customSymptoms', 'changes'] as const;
const FINISH_TABLES = [...TABLES, 'meta'] as const;

/** What `finish` returns for the inline red-flag notice (spec 005 AC27). */
export interface CheckInFinishResult {
  /** Alerts created by this evaluation plus existing live ones with the same `dedupKey` that are still unread. */
  redFlags: Alert[];
  showNotice: boolean;
}

/** Only the measures of a row, without `undefined` values; an `ostomyOutput` with no sub-field is dropped. */
function measuresOf(source: Measures): Measures {
  const out: Record<string, unknown> = {};
  for (const key of DAILY_HEALTH_MEASURE_KEYS) {
    let value: unknown = source[key];
    if (key === 'notes' && typeof value === 'string' && value.trim() === '') value = undefined;
    if (key === 'ostomyOutput' && value !== undefined) {
      const sub = Object.fromEntries(Object.entries(value as object).filter(([, v]) => v !== undefined));
      value = Object.keys(sub).length === 0 ? undefined : sub;
    }
    if (value !== undefined) out[key] = value;
  }
  return out as Measures;
}

export class DailyHealthService {
  constructor(private readonly deps: DailyHealthServiceDeps) {}

  /** Today's local date in the device zone (B3). */
  today(): LocalDateString {
    return localDateOf(this.deps.clock.now(), this.deps.clock.tz());
  }

  /** The bowel/ostomy modules enabled now (B5). */
  protected modules(): CheckInRedFlagModules {
    return { bowel: this.deps.modules.isEnabled('bowel'), ostomy: this.deps.modules.isEnabled('ostomy') };
  }

  protected checkDate(date: LocalDateString): void {
    LocalDate.parse(date);
    if (calendarDaysBetween(this.today(), date) > 0) throw new FutureCheckInDateError();
  }

  /**
   * B1 autosave (AC3, AC5): merges `partial` into the date's row and returns the saved row, or `undefined` when no
   * measure remains (the live row, if any, is soft-deleted with its Alerts). Setting a field on a soft-deleted date
   * revives the same row (same `id`) starting from the patch alone, and restores the Alerts deleted with it. No event,
   * no red-flag evaluation (AC27).
   */
  async patch(date: LocalDateString, partial: DailyHealthPatch): Promise<DailyHealth | undefined> {
    this.checkDate(date);
    const { uow, dailyHealth, clock, ids } = this.deps;
    return uow.run(TABLES, async () => {
      const existing = await dailyHealth.getByLocalDate(date, { includeDeleted: true });
      const live = existing?.deletedAt === undefined ? existing : undefined;
      const merged = measuresOf(clearBristolWhenNoBm({ ...(live === undefined ? {} : measuresOf(live)), ...partial }));
      if (!hasAnyMeasure(merged)) {
        if (live !== undefined) await this.removeRow(live, clock.now().toISOString());
        return undefined;
      }
      const saved = await dailyHealth.upsertByLocalDate({
        id: existing?.id ?? ids.uuid(),
        localDate: date,
        tz: clock.tz(),
        ...merged,
      });
      if (existing?.deletedAt !== undefined) await this.restoreAlerts(existing.id, existing.deletedAt);
      return saved;
    });
  }

  /**
   * B2 (AC22–AC26, AC29): runs on Done, route leave or the app being hidden. Evaluates the check-in red-flag rules for
   * `datesToReevaluate(date)` (recency guard today − 2), dedups against live Alerts (shared with reactions), puts new
   * Alerts, re-homes this row's red-flag Alerts whose rule no longer holds, records `meta.lastCheckInEvalAt`, commits,
   * then emits `dailyHealth.saved {id, localDate}` once. Idempotent; never deletes an existing red-flag Alert. A date
   * without a live row evaluates nothing and emits nothing.
   */
  async finish(date: LocalDateString): Promise<CheckInFinishResult> {
    // The callback must itself be an async function: Dexie keeps its transaction zone across native `await` only then.
    const outcome = await this.deps.uow.run(FINISH_TABLES, async () => this.evaluateDate(date));
    if (outcome.row !== undefined) {
      this.deps.events.emit({ type: 'dailyHealth.saved', id: outcome.row.id, localDate: outcome.row.localDate });
    }
    return { redFlags: outcome.redFlags, showNotice: outcome.redFlags.length > 0 };
  }

  /**
   * Evaluate-only `finish` for the reconcile job (AC27): same evaluation and Alert writes in one transaction, but no
   * `dailyHealth.saved` event and no notice result (created Alerts surface as the unread notice on Today).
   */
  async evaluateOnly(date: LocalDateString): Promise<void> {
    await this.deps.uow.run(FINISH_TABLES, async () => {
      await this.evaluateDate(date);
    });
  }

  /**
   * The evaluation part of `finish` without the event (used by the reconcile job). Must run inside a transaction over
   * `FINISH_TABLES`.
   */
  protected async evaluateDate(date: LocalDateString): Promise<{ row?: DailyHealth; redFlags: Alert[] }> {
    const { dailyHealth, meta, clock } = this.deps;
    const row = await dailyHealth.getByLocalDate(date);
    if (row === undefined) return { redFlags: [] };
    const today = this.today();
    const modules = this.modules();
    const rows = await dailyHealth.listBetween(EARLIEST_DATE, today);
    const hits: RedFlagHit[] = [];
    for (const day of datesToReevaluate(date, today, modules)) {
      for (const hit of evaluateCheckInRedFlags({ rows, date: day, today, modules })) {
        if (!hits.some((h) => h.dedupKey === hit.dedupKey)) hits.push(hit);
      }
    }
    await this.recheckOwnAlerts(row);
    const redFlags = await writeRedFlagHits(this.deps, hits);
    await meta.set(LAST_CHECKIN_EVAL_AT, clock.now().toISOString());
    return { row, redFlags };
  }

  /**
   * Spec 005 B6 for edits: a red-flag Alert of this row whose rule no longer holds for the row moves to another live
   * entry of its day that qualifies; with none, it is kept unchanged (it records what was shown).
   */
  protected async recheckOwnAlerts(row: DailyHealth): Promise<void> {
    const alerts = (await this.deps.alerts.listForRelated('daily_health', row.id)).filter((a) => a.kind === 'red_flag');
    if (alerts.length === 0) return;
    const hits = await this.checkInHitsAsOf(row.localDate);
    for (const alert of alerts) {
      if (!hits.some((hit) => hit.dedupKey === alert.dedupKey && hit.relatedId === row.id)) await this.rehome(alert);
    }
  }

  /** Soft-deletes the date's live row and its Alerts (one `deletedAt`, one tx; red flags re-home first). */
  async delete(date: LocalDateString): Promise<void> {
    const { uow, dailyHealth, clock } = this.deps;
    await uow.run(TABLES, async () => {
      const live = await dailyHealth.getByLocalDate(date);
      if (live === undefined) return;
      await this.removeRow(live, clock.now().toISOString());
    });
  }

  /**
   * Undo of `delete`: restores the date's tombstone and the Alerts carrying its `deletedAt`, except a red-flag Alert
   * whose `dedupKey` already has a live Alert. Nothing happens when the date already has a live row.
   */
  async restore(date: LocalDateString): Promise<void> {
    const { uow, dailyHealth } = this.deps;
    await uow.run(TABLES, async () => {
      const row = await dailyHealth.getByLocalDate(date, { includeDeleted: true });
      if (row?.deletedAt === undefined) return;
      await dailyHealth.restore(row.id);
      await this.restoreAlerts(row.id, row.deletedAt);
    });
  }

  /** Soft-deletes `row` and its live Alerts with `at`; a red-flag Alert moves to another qualifying entry if any. */
  protected async removeRow(row: DailyHealth, at: string): Promise<void> {
    const owned = await this.deps.alerts.listForRelated('daily_health', row.id);
    await this.deps.dailyHealth.softDelete(row.id, at);
    for (const alert of owned) {
      if (alert.kind === 'red_flag' && (await this.rehome(alert))) continue;
      await this.deps.alerts.softDelete(alert.id, at);
    }
  }

  protected async restoreAlerts(rowId: string, deletedAt: string): Promise<void> {
    const alerts = await this.deps.alerts.listForRelated('daily_health', rowId, { includeDeleted: true });
    for (const alert of alerts) {
      if (alert.deletedAt !== deletedAt) continue;
      // Never two live alerts for one rule/day.
      if (alert.kind === 'red_flag' && (await this.deps.alerts.findLiveByDedupKey(alert.dedupKey)) !== undefined) {
        continue;
      }
      await this.deps.alerts.restore(alert.id);
    }
  }

  /**
   * Spec 005 B6 re-homing applied to check-ins: moves a live red-flag Alert to another live entry of its day (the
   * `dedupKey` date) that still meets its rule — that day's reactions, oldest first, then that day's check-in when it
   * is not the Alert's own entry. Same Alert, `dedupKey`, status, `readAt` and message kept. False when none qualifies.
   */
  protected async rehome(alert: Alert): Promise<boolean> {
    const day = localDateOfRedFlagKey(alert.dedupKey);
    if (day === undefined) return false;
    const candidates: { entryId: string; hits: RedFlagHit[] }[] = [];
    const customs = await this.deps.customSymptoms.all({ includeDeleted: true });
    for (const reaction of await this.deps.reactions.listByLocalDate(day)) {
      const end = Date.parse(reaction.observedAt);
      const recentVomiting = await this.deps.reactions.listBetween(
        new Date(end - RED_FLAG_THRESHOLDS.vomitingWindowHours * HOUR_MS).toISOString(),
        reaction.observedAt,
      );
      candidates.push({
        entryId: reaction.id,
        hits: RedFlagRules.evaluateReaction({
          saved: [reaction],
          recentVomiting,
          now: new Date(end),
          customSymptoms: customs,
        }),
      });
    }
    const checkIn = await this.deps.dailyHealth.getByLocalDate(day);
    if (checkIn !== undefined && checkIn.id !== alert.relatedId) {
      candidates.push({ entryId: checkIn.id, hits: await this.checkInHitsAsOf(day) });
    }
    const hit = findRehomeHit(alert.dedupKey, candidates);
    if (hit === undefined) return false;
    await this.deps.alerts.put({ ...alert, relatedType: hit.relatedType, relatedId: hit.relatedId });
    return true;
  }

  /** Check-in rule hits for `date` "as of" that date (re-homing is not a new prompt: no recency guard). */
  protected async checkInHitsAsOf(date: LocalDateString): Promise<RedFlagHit[]> {
    return checkInHitsAsOf(this.deps, date);
  }
}
