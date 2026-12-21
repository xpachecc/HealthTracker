// FoodService (spec 004 §B5, §Technical Design; ADR-0007). Food identity is (`nameKey`, normalized brand) among live
// foods. `resolveOrCreate` runs inside the caller's transaction (MealService.logMeal); the other methods open their own.
// `tolerance` is only ever changed by `setTolerance` (DATA_MODEL invariant 8).
import { normalizeName } from '../../domain/foods/normalize';
import type { StageCode } from '../../domain/reference/diet-stages';
import type { FoodCategory } from '../../domain/reference/food-categories';
import type { FoodTag } from '../../domain/reference/food-tags';
import type { Preparation } from '../../domain/reference/preparations';
import type { QuantityUnit } from '../../domain/reference/units';
import type { Food, Tolerance } from '../../domain/schemas/food';
import {
  EntityNotFoundError,
  type EntityInput,
  type FoodsRepository,
  type MealsRepository,
  type UnitOfWork,
} from '../../repositories/types';
import type { DomainEvent } from '../events/domain-events';
import type { EventBus } from '../events/event-bus';
import type { Clock } from '../ports/clock';
import type { IdGenerator } from '../ports/ids';

export interface FoodServiceDeps {
  foods: FoodsRepository;
  meals: MealsRepository;
  uow: UnitOfWork;
  ids: IdGenerator;
  clock: Clock;
  events: EventBus<DomainEvent>;
}

/** Editable food fields (AC38). Omitted = unchanged; `null` = cleared. `tolerance` is not editable here (AC34). */
export interface FoodEdit {
  name?: string;
  brand?: string | null;
  category?: FoodCategory | null;
  tags?: FoodTag[];
  defaultUnit?: QuantityUnit;
  defaultQuantity?: number | null;
  defaultPreparation?: Preparation | null;
  proteinGPerUnit?: number | null;
  fiberGPerUnit?: number | null;
  isFluidDefault?: boolean;
  mlPerUnit?: number | null;
  earliestStage?: StageCode | null;
}

const EDITABLE_FIELDS = [
  'name',
  'brand',
  'category',
  'tags',
  'defaultUnit',
  'defaultQuantity',
  'defaultPreparation',
  'proteinGPerUnit',
  'fiberGPerUnit',
  'isFluidDefault',
  'mlPerUnit',
  'earliestStage',
] as const satisfies readonly (keyof FoodEdit)[];

export type TolerancePair = Pick<Food, 'tolerance' | 'toleranceUpdatedAt'>;

/** AC39: another live food already has this name + brand. Carries the name for the message only (never logged). */
export class FoodNameTakenError extends Error {
  override readonly name = 'FoodNameTakenError';
  constructor(readonly foodName: string) {
    super('A live food with this name and brand already exists');
  }
}

/** AC40: the food is still used (`useCount` > 0 or referenced by a live or deleted meal item). */
export class FoodInUseError extends Error {
  override readonly name = 'FoodInUseError';
  constructor() {
    super('The food is referenced by meals');
  }
}

/** Item values used when a brand-new food has no unbranded template (§B5). */
export interface NewFoodFallback {
  unit: QuantityUnit;
  isFluid: boolean;
}

export interface FoodResolution {
  food: Food;
  /** True when this call created the food. */
  created: boolean;
}

const brandKeyOf = (brand: string | undefined) => normalizeName(brand ?? '');
const trimmedBrand = (brand: string | undefined) => {
  const value = brand?.trim();
  return value === undefined || value === '' ? undefined : value;
};

export class FoodService {
  constructor(private readonly deps: FoodServiceDeps) {}

  /**
   * §B5: match a live food with equal `nameKey` and brand key (a hidden match is un-hidden); else create one with
   * `tolerance: 'not_tried'` and no `seedKey`, copying `category`, `tags`, `defaultUnit`, `isFluidDefault` and
   * `earliestStage` from the unbranded live food with the same `nameKey` (AC15), or — without one — `tags: []`,
   * `defaultUnit` = the item's unit and `isFluidDefault` = the item's `isFluid`. Must run inside a unit of work over
   * `foods` (and `changes`).
   */
  async resolveOrCreate(name: string, brand: string | undefined, fallback: NewFoodFallback): Promise<FoodResolution> {
    const { foods, ids } = this.deps;
    const nameKey = normalizeName(name);
    const brandKey = brandKeyOf(brand);
    const match = await foods.findLiveByKey(nameKey, brandKey);
    if (match !== undefined) {
      if (match.hiddenAt === undefined) return { food: match, created: false };
      const visible: Record<string, unknown> = { ...match };
      delete visible.hiddenAt;
      return { food: await foods.put(visible as EntityInput<Food>), created: false };
    }
    const template = brandKey === '' ? undefined : await foods.findLiveByKey(nameKey, '');
    const candidate: EntityInput<Food> = {
      id: ids.uuid(),
      name: name.trim(),
      nameKey,
      tags: template?.tags ?? [],
      defaultUnit: template?.defaultUnit ?? fallback.unit,
      isFluidDefault: template?.isFluidDefault ?? fallback.isFluid,
      tolerance: 'not_tried',
      isFavorite: false,
      useCount: 0,
    };
    const brandText = trimmedBrand(brand);
    if (brandText !== undefined) candidate.brand = brandText;
    if (template?.category !== undefined) candidate.category = template.category;
    if (template?.earliestStage !== undefined) candidate.earliestStage = template.earliestStage;
    return { food: await foods.put(candidate), created: true };
  }

  /** AC29: star / un-star. */
  async setFavorite(id: string, on: boolean): Promise<Food> {
    return this.modify(id, (food) => ({ ...food, isFavorite: on }));
  }

  /** AC30: "Hide from recents and search" sets `hiddenAt`. */
  async hide(id: string): Promise<Food> {
    const at = this.deps.clock.now().toISOString();
    return this.modify(id, (food) => (food.hiddenAt === undefined ? { ...food, hiddenAt: at } : food));
  }

  /**
   * AC33: the only path that changes `tolerance` (invariant 8). Saves `tolerance` + `toleranceUpdatedAt` = now, emits
   * `food.toleranceChanged` after commit and returns the previous pair; `undo()` writes that pair back exactly (also
   * removing `toleranceUpdatedAt` when it was absent) and emits the event again.
   */
  async setTolerance(
    foodId: string,
    tolerance: Tolerance,
  ): Promise<{ previous: TolerancePair; undo(): Promise<void> }> {
    const now = this.deps.clock.now().toISOString();
    let previous: TolerancePair | undefined;
    await this.modify(foodId, (food) => {
      previous = { tolerance: food.tolerance, toleranceUpdatedAt: food.toleranceUpdatedAt };
      return { ...food, tolerance, toleranceUpdatedAt: now };
    });
    this.deps.events.emit({ type: 'food.toleranceChanged', foodId });
    // `modify` always runs the callback before resolving.
    const before = previous as TolerancePair;
    return {
      previous: before,
      undo: async () => {
        await this.modify(foodId, (food) => {
          const restored: Record<string, unknown> = { ...food, tolerance: before.tolerance };
          if (before.toleranceUpdatedAt === undefined) delete restored.toleranceUpdatedAt;
          else restored.toleranceUpdatedAt = before.toleranceUpdatedAt;
          return restored as Food;
        });
        this.deps.events.emit({ type: 'food.toleranceChanged', foodId });
      },
    };
  }

  /**
   * AC38/AC39: applies the edit, recomputes `nameKey`, and refuses a (`nameKey`, brand) that another live food already
   * has (`FoodNameTakenError`). Validation is the Food schema (e.g. `mlPerUnit` only for count default units).
   */
  async update(foodId: string, patch: FoodEdit): Promise<Food> {
    const { foods, uow } = this.deps;
    return uow.run(['foods', 'changes'], async () => {
      const food = await foods.get(foodId);
      if (food === undefined) throw new EntityNotFoundError('foods', foodId);
      const next: Record<string, unknown> = { ...food };
      for (const field of EDITABLE_FIELDS) {
        const value = patch[field];
        if (value === undefined) continue;
        if (value === null) delete next[field];
        else next[field] = typeof value === 'string' ? value.trim() : value;
      }
      if (next.brand === '') delete next.brand;
      const name = String(next.name);
      next.nameKey = normalizeName(name);
      const clash = await foods.findLiveByKey(next.nameKey as string, brandKeyOf(next.brand as string | undefined));
      if (clash !== undefined && clash.id !== foodId) throw new FoodNameTakenError(name);
      return foods.put(next as EntityInput<Food>);
    });
  }

  /**
   * AC40: soft-deletes the food only when `useCount = 0` and no meal item (live or deleted) references it; otherwise
   * throws `FoodInUseError` (the UI offers "Hide from recents and search"). `undo()` restores it.
   */
  async deleteIfUnused(foodId: string): Promise<{ undo(): Promise<void> }> {
    const { foods, meals, uow } = this.deps;
    await uow.run(['foods', 'meals', 'changes'], async () => {
      const food = await foods.get(foodId);
      if (food === undefined) throw new EntityNotFoundError('foods', foodId);
      if (food.useCount > 0 || (await meals.listByFood(foodId, { includeDeleted: true })).length > 0)
        throw new FoodInUseError();
      await foods.softDelete(foodId);
    });
    return {
      undo: async () => {
        await uow.run(['foods', 'changes'], () => foods.restore(foodId));
      },
    };
  }

  private async modify(id: string, change: (food: Food) => Food): Promise<Food> {
    const { foods, uow } = this.deps;
    return uow.run(['foods', 'changes'], async () => {
      const food = await foods.get(id);
      if (food === undefined) throw new EntityNotFoundError('foods', id);
      return foods.put(change(food));
    });
  }
}
