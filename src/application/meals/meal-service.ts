// MealService (spec 004 §Technical Design, ARCH §6.1, ADR-0005/0007/0010). `logMeal` runs in ONE transaction over
// foods, meals, alerts (+ reads of dietStageEntries and profile) and changes: resolve foods → build the meal (derive
// `localDate`, `foodIds`, snapshot `mlPerUnit`) → validate → stage/constraint rules with `stageAt(eatenAt)` → put meal,
// alerts and food usage → commit → emit `meal.saved {id, localDate}`. A failure rejects with nothing written and no
// event; no health data is ever logged.
import type { ProfileConstraints } from '../../domain/alerts/constraint-match';
import { stageAt, type StagePeriod } from '../../domain/diet/stage-at';
import { normalizeName } from '../../domain/foods/normalize';
import { mealFoodIds, mealLocalDate } from '../../domain/meals/derive';
import type { Preparation } from '../../domain/reference/preparations';
import type { QuantityUnit } from '../../domain/reference/units';
import type { Alert } from '../../domain/schemas/alert';
import { isCountUnit, type Food } from '../../domain/schemas/food';
import { mealSchemaAt, type Meal, type MealItem, type MealType } from '../../domain/schemas/meal';
import type { PatientProfile } from '../../domain/schemas/patient-profile';
import {
  EntityNotFoundError,
  type AlertsRepository,
  type DietStageEntriesRepository,
  type EntityInput,
  type FoodsRepository,
  type MealsRepository,
  type ProfileRepository,
  type UnitOfWork,
} from '../../repositories/types';
import type { DomainEvent } from '../events/domain-events';
import type { EventBus } from '../events/event-bus';
import type { FoodService } from '../foods/food-service';
import type { Clock } from '../ports/clock';
import type { IdGenerator } from '../ports/ids';
import { diffAlerts } from './alert-diff';
import { EMPTY_CONSTRAINTS, buildItemNotes, type ItemNote, type NoteFood, type NoteSpec } from './build-notes';

export interface MealDraftItem {
  /** Stable item id (kept on edit); a new id is generated when absent. */
  id?: string;
  /** The food picked from the catalog, if any; the food is (re)resolved by name + brand when it doesn't match. */
  foodId?: string;
  foodName: string;
  brand?: string;
  preparation: Preparation;
  preparationOther?: string;
  quantity: number;
  unit: QuantityUnit;
  percentEaten?: number;
  proteinG?: number;
  fiberG?: number;
  isFluid: boolean;
  /**
   * The name and brand the item had when the form loaded it from a stored meal (edit, Repeat, Log again). While the
   * item's name and brand are unchanged from these, the picked food is kept even if it was renamed or re-branded since
   * (ADR-0007: history keeps its food id). Absent for items added in this form.
   */
  loadedName?: string;
  loadedBrand?: string;
}

export interface MealDraft {
  eatenAt: string;
  mealType: MealType;
  notes?: string;
  items: MealDraftItem[];
}

export interface PreviewContext {
  /** Per draft item (same order): the catalog food or the food it will create; `undefined` → a new food without template. */
  foods: readonly (NoteFood | undefined)[];
  stageEntries: readonly StagePeriod[];
  profile?: Pick<PatientProfile, 'allergies' | 'intolerances' | 'preferences'>;
}

export interface MealServiceDeps {
  foods: FoodsRepository;
  meals: MealsRepository;
  alerts: AlertsRepository;
  dietStages: DietStageEntriesRepository;
  profile: ProfileRepository;
  foodService: FoodService;
  uow: UnitOfWork;
  events: EventBus<DomainEvent>;
  clock: Clock;
  ids: IdGenerator;
}

export interface MealSaveResult {
  meal: Meal;
  alerts: Alert[];
}

interface ResolvedItem {
  item: MealItem;
  food: Food;
}

const brandKey = (brand: string | undefined) => normalizeName(brand ?? '');

function withoutUndefined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, field]) => field !== undefined)) as T;
}

export function constraintsOf(
  profile: Pick<PatientProfile, 'allergies' | 'intolerances' | 'preferences'> | undefined,
): ProfileConstraints {
  return profile === undefined
    ? EMPTY_CONSTRAINTS
    : { allergies: profile.allergies, intolerances: profile.intolerances, preferences: profile.preferences };
}

export class MealService {
  constructor(private readonly deps: MealServiceDeps) {}

  /** Inline notes before save (AC16–AC23): the same pure rules as `logMeal`, from data the caller already holds. */
  previewNotes(draft: MealDraft, context: PreviewContext): ItemNote[] {
    const stage = stageAt(context.stageEntries, draft.eatenAt)?.stageCode;
    const items = draft.items.map((item, index) => ({
      itemId: item.id ?? String(index),
      preparation: item.preparation,
      food: context.foods[index] ?? { name: item.foodName.trim(), nameKey: normalizeName(item.foodName), tags: [] },
    }));
    return buildItemNotes(items, stage, constraintsOf(context.profile));
  }

  async logMeal(draft: MealDraft): Promise<MealSaveResult> {
    const { uow, clock, ids } = this.deps;
    const result = await uow.run(['foods', 'meals', 'alerts', 'dietStageEntries', 'profile', 'changes'], async () => {
      const now = clock.now();
      const nowIso = now.toISOString();
      const resolved = await this.resolveItems(draft.items);
      const mealId = ids.uuid();
      const tz = clock.tz();
      const items = resolved.map((r) => r.item);
      const input = withoutUndefined({
        id: mealId,
        eatenAt: draft.eatenAt,
        mealType: draft.mealType,
        items,
        notes: draft.notes,
        tz,
      });
      mealSchemaAt(now).parse({
        ...input,
        createdAt: nowIso,
        updatedAt: nowIso,
        schemaVersion: 1,
        localDate: mealLocalDate(draft.eatenAt, tz),
        foodIds: mealFoodIds(items),
      });

      const notes = await this.notesFor(resolved, draft.eatenAt);
      const meal = await this.deps.meals.put(input);
      const alerts: Alert[] = [];
      for (const note of notes) alerts.push(await this.deps.alerts.put(this.alertFor(note, mealId)));
      await this.bumpUsage(
        resolved.map((r) => r.food),
        nowIso,
      );
      return { meal, alerts };
    });
    this.deps.events.emit({ type: 'meal.saved', id: result.meal.id, localDate: result.meal.localDate });
    return result;
  }

  /**
   * Edit (AC25, AC31, AC43): one transaction; re-runs the rules per item with the stage open at the (new) `eatenAt` and
   * diffs against the meal's live alerts (§B9); `useCount` +1 (and `lastUsedAt` = save time) for added foods, −1 (min 0)
   * for removed ones; `localDate` is recomputed by the repository. A changed `eatenAt` takes the device zone (DATA_MODEL
   * §1.2). Emits `meal.saved` after commit. Derived totals are never written.
   */
  async updateMeal(id: string, draft: MealDraft): Promise<MealSaveResult> {
    const { uow, clock } = this.deps;
    const result = await uow.run(['foods', 'meals', 'alerts', 'dietStageEntries', 'profile', 'changes'], async () => {
      const existing = await this.deps.meals.get(id);
      if (existing === undefined) throw new EntityNotFoundError('meals', id);
      const now = clock.now();
      const nowIso = now.toISOString();
      const resolved = await this.resolveItems(draft.items);
      const items = resolved.map((r) => r.item);
      const tz = draft.eatenAt === existing.eatenAt ? existing.tz : clock.tz();
      const input = withoutUndefined({
        id,
        eatenAt: draft.eatenAt,
        mealType: draft.mealType,
        items,
        notes: draft.notes,
        tz,
      });
      mealSchemaAt(now).parse({
        ...input,
        createdAt: existing.createdAt,
        updatedAt: nowIso,
        schemaVersion: existing.schemaVersion,
        localDate: mealLocalDate(draft.eatenAt, tz),
        foodIds: mealFoodIds(items),
      });

      const notes = await this.notesFor(resolved, draft.eatenAt);
      const meal = await this.deps.meals.put(input);
      const diff = diffAlerts(await this.deps.alerts.listForMeal(existing), notes);
      for (const alert of diff.remove) await this.deps.alerts.softDelete(alert.id);
      const created: Alert[] = [];
      for (const note of diff.create) created.push(await this.deps.alerts.put(this.alertFor(note, id)));

      const before = new Set(existing.foodIds);
      const after = new Set(meal.foodIds);
      await this.bumpUsage(
        resolved.map((r) => r.food).filter((food) => !before.has(food.id)),
        nowIso,
      );
      for (const foodId of before) if (!after.has(foodId)) await this.adjustUseCount(foodId, -1);
      return { meal, alerts: [...diff.keep, ...created] };
    });
    this.deps.events.emit({ type: 'meal.saved', id: result.meal.id, localDate: result.meal.localDate });
    return result;
  }

  /**
   * AC26/AC31: soft-deletes the meal and its live alerts (items via `relatedParentId`) with the SAME `deletedAt` in one
   * transaction; `useCount` − 1 per distinct food. Emits `meal.deleted` after commit.
   */
  async deleteMeal(id: string): Promise<void> {
    const { uow, clock } = this.deps;
    const meal = await uow.run(['foods', 'meals', 'alerts', 'changes'], async () => {
      const existing = await this.deps.meals.get(id);
      if (existing === undefined) throw new EntityNotFoundError('meals', id);
      const at = clock.now().toISOString();
      await this.deps.meals.softDelete(id, at);
      for (const alert of await this.deps.alerts.listForMeal(existing)) await this.deps.alerts.softDelete(alert.id, at);
      for (const foodId of existing.foodIds) await this.adjustUseCount(foodId, -1);
      return existing;
    });
    this.deps.events.emit({ type: 'meal.deleted', id, localDate: meal.localDate });
  }

  /**
   * Undo of `deleteMeal` (AC26/AC31): restores the meal and exactly the alerts carrying its `deletedAt`; `useCount` + 1
   * per distinct food. A live meal is left as it is (no event). Emits `meal.restored` after commit.
   */
  async restoreMeal(id: string): Promise<void> {
    const meal = await this.deps.uow.run(['foods', 'meals', 'alerts', 'changes'], async () => {
      const existing = await this.deps.meals.get(id, { includeDeleted: true });
      if (existing === undefined) throw new EntityNotFoundError('meals', id);
      if (existing.deletedAt === undefined) return undefined;
      const owned = await this.deps.alerts.listForMeal(existing, { includeDeleted: true });
      for (const alert of owned) if (alert.deletedAt === existing.deletedAt) await this.deps.alerts.restore(alert.id);
      await this.deps.meals.restore(id);
      for (const foodId of existing.foodIds) await this.adjustUseCount(foodId, 1);
      return existing;
    });
    if (meal !== undefined) this.deps.events.emit({ type: 'meal.restored', id, localDate: meal.localDate });
  }

  /** `useCount` + `delta`, never below 0; `lastUsedAt` untouched. Deleted foods are updated too (history stays exact). */
  protected async adjustUseCount(foodId: string, delta: number): Promise<void> {
    const food = await this.deps.foods.get(foodId, { includeDeleted: true });
    if (food === undefined) return;
    await this.deps.foods.put({ ...food, useCount: Math.max(0, food.useCount + delta) });
  }

  /** Rules for each resolved item with the stage open at `eatenAt` and the profile constraints (read in the same tx). */
  protected async notesFor(resolved: readonly ResolvedItem[], eatenAt: string): Promise<NoteSpec[]> {
    const stage = stageAt(await this.deps.dietStages.listLive(), eatenAt)?.stageCode;
    const constraints = constraintsOf(await this.deps.profile.get());
    const inputs = resolved.map(({ item, food }) => ({ itemId: item.id, preparation: item.preparation, food }));
    return buildItemNotes(inputs, stage, constraints).flatMap((note) => note.notes);
  }

  protected alertFor(note: NoteSpec, mealId: string): EntityInput<Alert> {
    return withoutUndefined({
      id: this.deps.ids.uuid(),
      kind: 'stage_note' as const,
      source: 'rules' as const,
      status: 'unread' as const,
      message: note.message,
      messageKey: note.messageKey,
      messageParams: note.messageParams,
      relatedType: 'meal_item' as const,
      relatedId: note.itemId,
      relatedParentId: mealId,
      stageCode: note.stageCode,
      ruleId: note.ruleId,
      dedupKey: note.dedupKey,
      refinementStatus: 'not_applicable' as const,
    });
  }

  /** AC31: `lastUsedAt` = save time and `useCount` + 1 for each distinct food. */
  protected async bumpUsage(foods: readonly Food[], at: string): Promise<void> {
    const seen = new Set<string>();
    for (const food of foods) {
      if (seen.has(food.id)) continue;
      seen.add(food.id);
      const current = (await this.deps.foods.get(food.id, { includeDeleted: true })) ?? food;
      await this.deps.foods.put({ ...current, lastUsedAt: at, useCount: current.useCount + 1 });
    }
  }

  /**
   * Keeps the picked food when the item's name and brand match the food, or are unchanged from what the form loaded
   * (a food renamed since keeps its link — review 004 B-1); a deleted food on an old meal is kept too. Otherwise the
   * typed name and brand are resolved or created (§B5). Builds the item with `foodName`/`brand` snapshots and the `mlPerUnit`
   * snapshot when the item's count unit equals the food's default unit (DM-004-3).
   */
  protected async resolveItems(items: readonly MealDraftItem[]): Promise<ResolvedItem[]> {
    const resolved: ResolvedItem[] = [];
    for (const draft of items) {
      let food: Food | undefined;
      if (draft.foodId !== undefined) {
        const picked = await this.deps.foods.get(draft.foodId, { includeDeleted: true });
        const matchesFood =
          picked !== undefined &&
          picked.nameKey === normalizeName(draft.foodName) &&
          brandKey(picked.brand) === brandKey(draft.brand);
        const unchangedFromLoaded =
          draft.loadedName !== undefined &&
          normalizeName(draft.loadedName) === normalizeName(draft.foodName) &&
          brandKey(draft.loadedBrand) === brandKey(draft.brand);
        if (picked !== undefined && (matchesFood || unchangedFromLoaded)) food = picked;
      }
      food ??= (
        await this.deps.foodService.resolveOrCreate(draft.foodName, draft.brand, {
          unit: draft.unit,
          isFluid: draft.isFluid,
        })
      ).food;
      const snapshotMl = food.mlPerUnit !== undefined && draft.unit === food.defaultUnit && isCountUnit(draft.unit);
      const item: MealItem = withoutUndefined({
        id: draft.id ?? this.deps.ids.uuid(),
        foodId: food.id,
        foodName: food.name,
        brand: food.brand,
        preparation: draft.preparation,
        preparationOther: draft.preparation === 'other' ? draft.preparationOther : undefined,
        quantity: draft.quantity,
        unit: draft.unit,
        percentEaten: draft.percentEaten,
        proteinG: draft.proteinG,
        fiberG: draft.fiberG,
        isFluid: draft.isFluid,
        mlPerUnit: snapshotMl ? food.mlPerUnit : undefined,
      });
      resolved.push({ item, food });
    }
    return resolved;
  }
}
