// Meals repository (spec 004 §Technical Design, ADR-0007/0008). The write path derives `localDate` and `foodIds` with
// domain functions and never accepts them from callers (DATA_MODEL invariants 1 and 9) — also on the import path.
import { mealFoodIds, mealLocalDate } from '../../domain/meals/derive';
import { MealSchema, type Meal } from '../../domain/schemas/meal';
import type { EarlierMealsPage, MealWriteInput, MealsRepository, ReadOptions } from '../types';
import { DexieRepository, type RepositoryContext } from './base-repository';
import { newestLocalDates } from './newest-local-dates';

export const MEAL_SCHEMA_VERSION = 1;

const MINUTE_MS = 60_000;

export class DexieMealsRepository extends DexieRepository<Meal> implements MealsRepository {
  constructor(ctx: RepositoryContext) {
    super(ctx, { table: 'meals', schema: MealSchema, schemaVersion: MEAL_SCHEMA_VERSION });
  }

  override async put(input: MealWriteInput): Promise<Meal> {
    return this.write(async () => {
      const existing = await this.table().get(input.id);
      const tz = input.tz ?? existing?.tz ?? this.ctx.clock.tz();
      return super.put({
        ...input,
        tz,
        localDate: mealLocalDate(input.eatenAt, tz),
        foodIds: mealFoodIds(input.items),
      });
    });
  }

  override async bulkUpsert(entities: Meal[], opts: { preserveTimestamps: boolean }): Promise<void> {
    const derived = entities.map((meal) => ({
      ...meal,
      localDate: mealLocalDate(meal.eatenAt, meal.tz),
      foodIds: mealFoodIds(meal.items),
    }));
    await super.bulkUpsert(derived, opts);
  }

  newestLocalDates(limit: number): Promise<string[]> {
    return newestLocalDates(this.table(), limit);
  }

  async listByLocalDate(localDate: string, opts?: ReadOptions): Promise<Meal[]> {
    return this.visible(await this.table().where('localDate').equals(localDate).sortBy('eatenAt'), opts);
  }

  async listBetween(from: string, to: string, opts?: ReadOptions): Promise<Meal[]> {
    return this.visible(await this.table().where('eatenAt').between(from, to, true, true).toArray(), opts);
  }

  async listByFood(foodId: string, opts?: ReadOptions): Promise<Meal[]> {
    return this.visible(await this.table().where('foodIds').equals(foodId).sortBy('eatenAt'), opts);
  }

  async listSuggestions(observedAt: string, windowMinutes: number): Promise<Meal[]> {
    const from = new Date(Date.parse(observedAt) - windowMinutes * MINUTE_MS).toISOString();
    const meals = await this.listBetween(from, observedAt);
    return meals.sort((a, b) => b.eatenAt.localeCompare(a.eatenAt));
  }

  async listEarlierByDay(before: string, days: number): Promise<EarlierMealsPage> {
    const page: EarlierMealsPage = { days: [] };
    // Newest first below `before`; stop at the first live meal of the day after the page is full.
    await this.table()
      .where('eatenAt')
      .below(before)
      .reverse()
      .until(() => page.nextBefore !== undefined)
      .each((meal) => {
        if (meal.deletedAt !== undefined) return;
        const last = page.days[page.days.length - 1];
        if (last !== undefined && last.localDate === meal.localDate) {
          last.meals.push(meal);
        } else if (page.days.length < days) {
          page.days.push({ localDate: meal.localDate, meals: [meal] });
        } else {
          page.nextBefore = last?.meals[last.meals.length - 1]?.eatenAt ?? before;
        }
      });
    return page;
  }
}
