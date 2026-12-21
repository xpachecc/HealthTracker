// ReactionService (spec 005 §Technical Design, ARCH §6.2, ADR-0005/0010). `logReaction` runs in ONE transaction over
// reactions, customSymptoms, alerts, meals (read) and changes: create a new custom symptom → build the members
// (shared fields, derived `localDate`, group id) → validate each → check the linked meals → load the 24 h vomiting
// window → static red-flag rules → dedup against live alerts → put reactions and new alerts → commit → emit
// `reaction.saved {id, localDate}` per member. A failure rejects with nothing written and no event; no health data is
// ever logged.
import { RedFlagRules } from '../../domain/alerts/red-flag-provider';
import { findRehomeHit, localDateOfRedFlagKey, type RedFlagHit } from '../../domain/alerts/red-flag-rules';
import {
  isBuiltInSymptomCode,
  builtInGroupOf,
  type PainLocation,
  type SymptomGroup,
} from '../../domain/reference/symptoms';
import type { Alert } from '../../domain/schemas/alert';
import type { CustomSymptom } from '../../domain/schemas/custom-symptom';
import { REACTION_LIMITS, isCustomSymptomCode, reactionSchemaAt, type Reaction } from '../../domain/schemas/reaction';
import {
  EntityNotFoundError,
  type AlertsRepository,
  type CustomSymptomsRepository,
  type DailyHealthRepository,
  type MealsRepository,
  type ReactionsRepository,
  type UnitOfWork,
} from '../../repositories/types';
import { writeRedFlagHits } from '../alerts/red-flag-writer';
import { checkInHitsAsOf } from '../daily-health/checkin-hits';
import type { DomainEvent } from '../events/domain-events';
import type { EventBus } from '../events/event-bus';
import type { ModuleRegistry } from '../modules/types';
import type { Clock } from '../ports/clock';
import type { IdGenerator } from '../ports/ids';
import { buildMembers, type MemberSymptom, type SharedReactionFields } from './build-members';
import type { CustomSymptomService } from './custom-symptom-service';

const HOUR_MS = 3_600_000;
/** Edits and deletes may re-home a red-flag Alert to the day's check-in, so they also read `dailyHealth` (C5). */
const EDIT_TABLES = ['reactions', 'customSymptoms', 'alerts', 'meals', 'dailyHealth', 'changes'] as const;
const DELETE_TABLES = ['reactions', 'customSymptoms', 'alerts', 'dailyHealth', 'changes'] as const;

/** A chosen symptom: an existing code (built-in or `custom:<id>`) or a new custom symptom (name + group, AC14). */
export type ReactionDraftSymptom = (
  { code: string; newCustom?: undefined } | { code?: undefined; newCustom: { name: string; group: SymptomGroup } }
) & {
  severity: number;
  painLocation?: PainLocation;
  vomitCount?: number;
};

export interface ReactionDraft {
  observedAt: string;
  mealIds: string[];
  notFoodRelated: boolean;
  symptoms: ReactionDraftSymptom[];
  onsetMinutes?: number;
  durationMinutes?: number;
  notes?: string;
}

export interface ReactionSaveResult {
  reactions: Reaction[];
  /**
   * The red-flag alerts the notice shows, in rule order: alerts created by this save plus existing live alerts with
   * the same `dedupKey` that are still unread (AC30). Existing read alerts are not included.
   */
  redFlags: Alert[];
  showNotice: boolean;
}

/** Why the linked meals are not accepted (B5); the form shows "That meal is after the symptom time" for the latter. */
export type ReactionLinkProblem = 'meal_not_found' | 'meal_after_symptom';

export class ReactionLinkError extends Error {
  override readonly name = 'ReactionLinkError';
  constructor(
    readonly problem: ReactionLinkProblem,
    readonly mealId: string,
  ) {
    super(`Linked meal rejected: ${problem}`);
  }
}

export class UnknownSymptomError extends Error {
  override readonly name = 'UnknownSymptomError';
  constructor() {
    super('Unknown or deleted symptom');
  }
}

export interface ReactionServiceDeps {
  reactions: ReactionsRepository;
  customSymptoms: CustomSymptomsRepository;
  meals: MealsRepository;
  alerts: AlertsRepository;
  /** Read only: the day's check-in is a re-homing candidate (spec 006 C5). */
  dailyHealth: Pick<DailyHealthRepository, 'getByLocalDate' | 'listBetween'>;
  /** Bowel/ostomy modules for the check-in rules (spec 006 C5). */
  modules: Pick<ModuleRegistry, 'isEnabled'>;
  customSymptomService: CustomSymptomService;
  uow: UnitOfWork;
  events: EventBus<DomainEvent>;
  clock: Clock;
  ids: IdGenerator;
}

export class ReactionService {
  constructor(private readonly deps: ReactionServiceDeps) {}

  async logReaction(draft: ReactionDraft): Promise<ReactionSaveResult> {
    const { uow, clock, ids } = this.deps;
    const result = await uow.run(['reactions', 'customSymptoms', 'alerts', 'meals', 'changes'], async () => {
      const now = clock.now();
      const { symptoms, customs } = await this.resolveSymptoms(draft.symptoms);
      const shared: SharedReactionFields = {
        observedAt: draft.observedAt,
        tz: clock.tz(),
        mealIds: draft.mealIds,
        notFoodRelated: draft.notFoodRelated,
        onsetMinutes: draft.onsetMinutes,
        durationMinutes: draft.durationMinutes,
        notes: draft.notes,
      };
      const members = buildMembers({
        shared,
        symptoms,
        ids: symptoms.map(() => ids.uuid()),
        entryGroupId: ids.uuid(),
      });
      const nowIso = now.toISOString();
      const parsed = members.map((member) =>
        reactionSchemaAt(now).parse({ ...member, createdAt: nowIso, updatedAt: nowIso, schemaVersion: 1 }),
      );
      await this.checkMeals(draft.observedAt, parsed[0]?.mealIds ?? []);

      const hits = await this.evaluate(parsed, customs, now);
      const saved: Reaction[] = [];
      for (const member of members) saved.push(await this.deps.reactions.put(member));
      const redFlags = await this.applyHits(hits);
      return { reactions: saved, redFlags, showNotice: redFlags.length > 0 };
    });
    for (const reaction of result.reactions) {
      this.deps.events.emit({ type: 'reaction.saved', id: reaction.id, localDate: reaction.localDate });
    }
    return result;
  }

  /**
   * Edit of a symptom entry (AC34, AC35; B4): `reactionId` is any member. Shared fields apply to every live member;
   * a symptom kept in the draft keeps its row (matched by code); a new symptom becomes a member with the group's
   * `entryGroupId` (a single entry gaining a second symptom gets a new group id); a removed symptom is soft-deleted
   * together with its Alerts (same `deletedAt` — user decision 2026-10-26). A changed `observedAt` recomputes
   * `localDate` and takes the device zone. Red flags are evaluated as on a new save (dedup + recency); alerts of
   * symptoms that stay are never deleted, even when a rule no longer holds. Emits `reaction.saved` per member and
   * `reaction.deleted` per removed member after commit.
   */
  async updateGroup(reactionId: string, draft: ReactionDraft): Promise<ReactionSaveResult> {
    const { uow, clock, ids } = this.deps;
    const outcome = await uow.run(EDIT_TABLES, async () => {
      const current = await this.loadGroup(reactionId);
      const anchor = current[0];
      if (anchor === undefined) throw new EntityNotFoundError('reactions', reactionId);
      const now = clock.now();
      const nowIso = now.toISOString();
      const { symptoms, customs } = await this.resolveSymptoms(draft.symptoms);
      const groupId = anchor.entryGroupId ?? (symptoms.length >= 2 ? ids.uuid() : undefined);
      const byCode = new Map(current.map((member) => [member.symptomCode, member]));
      const members = buildMembers({
        shared: {
          observedAt: draft.observedAt,
          tz: draft.observedAt === anchor.observedAt ? anchor.tz : clock.tz(),
          mealIds: draft.mealIds,
          notFoodRelated: draft.notFoodRelated,
          onsetMinutes: draft.onsetMinutes,
          durationMinutes: draft.durationMinutes,
          notes: draft.notes,
        },
        symptoms,
        ids: symptoms.map((symptom) => byCode.get(symptom.code)?.id ?? ids.uuid()),
        entryGroupId: groupId ?? ids.uuid(),
      }).map((member) => (groupId === undefined ? member : { ...member, entryGroupId: groupId }));
      const parsed = members.map((member) =>
        reactionSchemaAt(now).parse({ ...member, createdAt: nowIso, updatedAt: nowIso, schemaVersion: 1 }),
      );
      await this.checkMeals(draft.observedAt, parsed[0]?.mealIds ?? [], new Set(anchor.mealIds));

      const keptIds = new Set(members.map((member) => member.id));
      const removed = current.filter((member) => !keptIds.has(member.id));
      const saved: Reaction[] = [];
      for (const member of members) saved.push(await this.deps.reactions.put(member));
      await this.leave(removed, nowIso);
      await this.recheckKept(saved);
      const redFlags = await this.applyHits(await this.evaluate(parsed, customs, now));
      return { result: { reactions: saved, redFlags, showNotice: redFlags.length > 0 }, removed };
    });
    for (const reaction of outcome.removed) {
      this.deps.events.emit({ type: 'reaction.deleted', id: reaction.id, localDate: reaction.localDate });
    }
    for (const reaction of outcome.result.reactions) {
      this.deps.events.emit({ type: 'reaction.saved', id: reaction.id, localDate: reaction.localDate });
    }
    return outcome.result;
  }

  /**
   * AC36: soft-deletes the entry (`reactionId` = any member; the whole live group) and the members' live Alerts with
   * ONE `deletedAt` in one transaction — except a red-flag Alert that another live entry of its day still qualifies
   * for, which moves to that entry (B6 re-homing, user decision 2026-10-26). Returns the deleted member ids. Emits
   * `reaction.deleted` per member.
   */
  async delete(reactionId: string): Promise<string[]> {
    const { uow, clock } = this.deps;
    const members = await uow.run(DELETE_TABLES, async () => {
      const group = await this.loadGroup(reactionId);
      if (group.length === 0) throw new EntityNotFoundError('reactions', reactionId);
      await this.leave(group, clock.now().toISOString());
      return group;
    });
    for (const member of members) {
      this.deps.events.emit({ type: 'reaction.deleted', id: member.id, localDate: member.localDate });
    }
    return members.map((member) => member.id);
  }

  /**
   * Undo of `delete` (AC36): restores the members and Alerts carrying the deleted row's `deletedAt` (members removed by
   * an earlier edit keep their own timestamp and stay deleted). A red-flag Alert is not restored while a live Alert with
   * its `dedupKey` exists (moved to another entry, or created since). A live row is left as it is (no event).
   */
  async restore(reactionId: string): Promise<void> {
    const { uow } = this.deps;
    const members = await uow.run(['reactions', 'alerts', 'changes'], async () => {
      const anchor = await this.deps.reactions.get(reactionId, { includeDeleted: true });
      if (anchor === undefined) throw new EntityNotFoundError('reactions', reactionId);
      const { deletedAt } = anchor;
      if (deletedAt === undefined) return [];
      const group =
        anchor.entryGroupId === undefined
          ? [anchor]
          : await this.deps.reactions.listGroup(anchor.entryGroupId, anchor.observedAt, { includeDeleted: true });
      const restored = group.filter((member) => member.deletedAt === deletedAt);
      for (const member of restored) {
        const alerts = await this.deps.alerts.listForRelated('reaction', member.id, { includeDeleted: true });
        for (const alert of alerts) {
          if (alert.deletedAt !== deletedAt) continue;
          // Never two live alerts for one rule/day: skip when the day's alert lives on (moved or created since).
          if (alert.kind === 'red_flag' && (await this.deps.alerts.findLiveByDedupKey(alert.dedupKey)) !== undefined) {
            continue;
          }
          await this.deps.alerts.restore(alert.id);
        }
        await this.deps.reactions.restore(member.id);
      }
      return restored;
    });
    for (const member of members) {
      this.deps.events.emit({ type: 'reaction.restored', id: member.id, localDate: member.localDate });
    }
  }

  /** The live members of the entry containing `reactionId` (just that row when it has no group); [] if not live. */
  protected async loadGroup(reactionId: string): Promise<Reaction[]> {
    const reaction = await this.deps.reactions.get(reactionId);
    if (reaction === undefined) return [];
    if (reaction.entryGroupId === undefined) return [reaction];
    return this.deps.reactions.listGroup(reaction.entryGroupId, reaction.observedAt);
  }

  /**
   * Members leaving the day (entry deleted, or removed by a group edit): soft-deletes them and their live Alerts with
   * the same `deletedAt` (ADR-0003 rev), except red-flag Alerts that move to another live entry of their day that still
   * meets the rule (B6 re-homing, user decision 2026-10-26).
   */
  protected async leave(members: readonly Reaction[], at: string): Promise<void> {
    const owned: Alert[] = [];
    for (const member of members) {
      owned.push(...(await this.deps.alerts.listForRelated('reaction', member.id)));
      await this.deps.reactions.softDelete(member.id, at);
    }
    for (const alert of owned) {
      if (alert.kind === 'red_flag' && (await this.rehome(alert))) continue;
      await this.deps.alerts.softDelete(alert.id, at);
    }
  }

  /**
   * After an edit, a red-flag Alert whose entry no longer meets its rule moves to another live entry of its day that
   * does; with none, it stays unchanged (it records what was shown, AC35).
   */
  protected async recheckKept(saved: readonly Reaction[]): Promise<void> {
    const customs = await this.deps.customSymptoms.all({ includeDeleted: true });
    for (const member of saved) {
      const alerts = (await this.deps.alerts.listForRelated('reaction', member.id)).filter(
        (a) => a.kind === 'red_flag',
      );
      if (alerts.length === 0) continue;
      const hits = await this.hitsFor(member, customs);
      for (const alert of alerts) {
        if (!hits.some((hit) => hit.dedupKey === alert.dedupKey)) await this.rehome(alert);
      }
    }
  }

  /**
   * Moves a live red-flag Alert to the oldest other live entry of its day that meets its rule — that day's reactions,
   * then that day's check-in (spec 006 C5) — (same `dedupKey`; status, `readAt` and the stored message are kept).
   * Returns false when no other entry qualifies.
   */
  protected async rehome(alert: Alert): Promise<boolean> {
    const day = localDateOfRedFlagKey(alert.dedupKey);
    if (day === undefined) return false;
    const customs = await this.deps.customSymptoms.all({ includeDeleted: true });
    const candidates: { entryId: string; hits: RedFlagHit[] }[] = [];
    for (const reaction of await this.deps.reactions.listByLocalDate(day)) {
      if (reaction.id === alert.relatedId) continue;
      candidates.push({ entryId: reaction.id, hits: await this.hitsFor(reaction, customs) });
    }
    // Spec 006 C5 (user decision 2026-10-27): the day's live check-in comes after the day's reactions.
    const checkIn = await this.deps.dailyHealth.getByLocalDate(day);
    if (checkIn !== undefined) candidates.push({ entryId: checkIn.id, hits: await checkInHitsAsOf(this.deps, day) });
    const hit = findRehomeHit(alert.dedupKey, candidates);
    if (hit === undefined) return false;
    await this.deps.alerts.put({ ...alert, relatedType: hit.relatedType, relatedId: hit.relatedId });
    return true;
  }

  /**
   * Rule hits of one live reaction with its own 24 h vomiting window. Re-homing is not a new prompt, so the 48 h
   * recency guard does not apply (evaluated "as of" the entry's own time).
   */
  protected async hitsFor(reaction: Reaction, customs: readonly CustomSymptom[]): Promise<RedFlagHit[]> {
    const end = Date.parse(reaction.observedAt);
    const recentVomiting = await this.deps.reactions.listBetween(
      new Date(end - 24 * HOUR_MS).toISOString(),
      reaction.observedAt,
    );
    return RedFlagRules.evaluateReaction({
      saved: [reaction],
      recentVomiting,
      now: new Date(end),
      customSymptoms: customs,
    });
  }

  /**
   * Resolves each chosen symptom to a code and group: new custom symptoms are created (or resolved to an existing
   * built-in/custom one, AC15) in the enclosing transaction; existing custom codes must name a live custom symptom.
   * A symptom chosen twice is kept once (first occurrence).
   */
  protected async resolveSymptoms(
    chosen: readonly ReactionDraftSymptom[],
  ): Promise<{ symptoms: MemberSymptom[]; customs: CustomSymptom[] }> {
    const symptoms: MemberSymptom[] = [];
    const customs: CustomSymptom[] = [];
    for (const symptom of chosen) {
      const { code, group, custom } = await this.resolveCode(symptom);
      if (custom !== undefined) customs.push(custom);
      if (symptoms.some((member) => member.code === code)) continue;
      symptoms.push({
        code,
        group,
        severity: symptom.severity,
        painLocation: symptom.painLocation,
        vomitCount: symptom.vomitCount,
      });
    }
    if (symptoms.length === 0) throw new UnknownSymptomError();
    return { symptoms, customs };
  }

  private async resolveCode(
    symptom: ReactionDraftSymptom,
  ): Promise<{ code: string; group: SymptomGroup; custom?: CustomSymptom }> {
    if (symptom.newCustom !== undefined) {
      const resolved = await this.deps.customSymptomService.create(symptom.newCustom.name, symptom.newCustom.group);
      if (resolved.kind === 'built_in') return { code: resolved.code, group: builtInGroupOf(resolved.code) };
      return { code: resolved.code, group: resolved.customSymptom.group, custom: resolved.customSymptom };
    }
    const { code } = symptom;
    if (isBuiltInSymptomCode(code)) return { code, group: builtInGroupOf(code) };
    if (!isCustomSymptomCode(code)) throw new UnknownSymptomError();
    const custom = await this.deps.customSymptoms.get(code.slice('custom:'.length));
    if (custom === undefined) throw new UnknownSymptomError();
    return { code, group: custom.group, custom };
  }

  /**
   * B5: every linked meal exists with `eatenAt ≤ observedAt + 5 min`. A new link needs a live meal; a link the entry
   * already had may point to a meal deleted since (links are never rewritten — DATA_MODEL §5 inv. 3).
   */
  protected async checkMeals(
    observedAt: string,
    mealIds: readonly string[],
    alreadyLinked: ReadonlySet<string> = new Set(),
  ): Promise<void> {
    const latest = Date.parse(observedAt) + REACTION_LIMITS.futureToleranceMs;
    for (const mealId of mealIds) {
      const meal = await this.deps.meals.get(mealId, { includeDeleted: alreadyLinked.has(mealId) });
      if (meal === undefined) throw new ReactionLinkError('meal_not_found', mealId);
      if (Date.parse(meal.eatenAt) > latest) throw new ReactionLinkError('meal_after_symptom', mealId);
    }
  }

  /** Static rules over the saved members with the 24 h vomiting window before them (B6). */
  protected async evaluate(
    saved: readonly Reaction[],
    customs: readonly CustomSymptom[],
    now: Date,
  ): Promise<RedFlagHit[]> {
    const first = saved[0];
    if (first === undefined) return [];
    const end = Date.parse(first.observedAt);
    const recentVomiting = await this.deps.reactions.listBetween(
      new Date(end - 24 * HOUR_MS).toISOString(),
      first.observedAt,
    );
    return RedFlagRules.evaluateReaction({ saved, recentVomiting, now, customSymptoms: customs });
  }

  /**
   * Dedup per rule and local day (AC30): an existing live alert with the same `dedupKey` means no new alert; it joins
   * the notice only while unread. New alerts are put in rule order.
   */
  protected async applyHits(hits: readonly RedFlagHit[]): Promise<Alert[]> {
    return writeRedFlagHits(this.deps, hits);
  }
}
