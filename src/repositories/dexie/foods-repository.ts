// Food catalog repository (spec 004 §Technical Design, DATA_MODEL §3.4). Writes go through the base repository
// (metadata + one change row); callers that write are FoodService and FoodSeedService.
import { normalizeName } from '../../domain/foods/normalize';
import { FoodSchema, type Food } from '../../domain/schemas/food';
import type { FoodsRepository, ReadOptions } from '../types';
import { DexieRepository, type RepositoryContext } from './base-repository';

export const FOOD_SCHEMA_VERSION = 1;

const isLive = (food: Food) => food.deletedAt === undefined;
const isVisible = (food: Food) => isLive(food) && food.hiddenAt === undefined;

export class DexieFoodsRepository extends DexieRepository<Food> implements FoodsRepository {
  constructor(ctx: RepositoryContext) {
    super(ctx, { table: 'foods', schema: FoodSchema, schemaVersion: FOOD_SCHEMA_VERSION });
  }

  async findLiveByKey(nameKey: string, brandKey: string): Promise<Food | undefined> {
    const rows = await this.table().where('nameKey').equals(nameKey).toArray();
    return rows.find((food) => isLive(food) && normalizeName(food.brand ?? '') === brandKey);
  }

  async listRecent(limit: number): Promise<Food[]> {
    // Rows without `lastUsedAt` are not in the index, so never-used foods are never "recent".
    return this.table().orderBy('lastUsedAt').reverse().filter(isVisible).limit(limit).toArray();
  }

  async listFavorites(): Promise<Food[]> {
    return this.table()
      .filter((food) => isVisible(food) && food.isFavorite)
      .toArray();
  }

  async listAllLive(): Promise<Food[]> {
    return this.table().filter(isVisible).toArray();
  }

  async getBySeedKey(seedKey: string, opts?: ReadOptions): Promise<Food | undefined> {
    const rows = await this.table().where('seedKey').equals(seedKey).toArray();
    return this.visible(rows, opts)[0];
  }
}
