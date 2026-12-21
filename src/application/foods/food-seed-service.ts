// FoodSeedService (spec 004 §Data "Seeding rules", DM-004-7, ADR-0007). Run by the `meals.ensureSeeds` reconcile job on
// `app.started` and `import.completed`. One transaction over foods, meta and changes:
// - each seed row is looked up by `seedKey` INCLUDING soft-deleted rows; missing → inserted with its fixed id, unless a
//   live user food with the same `nameKey` and no brand exists (skipped while it does; user decision 2026-10-26);
// - soft-deleted seed rows are never resurrected or updated;
// - when `meta.seedVersion` < SEED_VERSION, a seed field is overwritten only if the stored value still equals the
//   previous seed version's value (user edits win);
// - `tolerance`, `isFavorite`, `hiddenAt`, `useCount`, `lastUsedAt` are never touched after insert;
// then `meta.seedVersion = SEED_VERSION`. Idempotent; emits no events.
import { normalizeName } from '../../domain/foods/normalize';
import {
  PREVIOUS_SEED_VALUES,
  SEED_FOODS,
  SEED_ROW_DEFAULTS,
  SEED_VERSION,
  type SeedFood,
  type SeedFoodValues,
} from '../../domain/reference/seed-foods';
import type { Food } from '../../domain/schemas/food';
import type { EntityInput, FoodsRepository, MetaStore, UnitOfWork } from '../../repositories/types';

/** Seed content; injectable so tests can simulate a seed bump. */
export interface SeedCatalog {
  version: number;
  rows: readonly SeedFood[];
  previous: Readonly<Record<number, Readonly<Record<string, Partial<SeedFoodValues>>>>>;
}

export interface FoodSeedServiceDeps {
  foods: FoodsRepository;
  meta: MetaStore;
  uow: UnitOfWork;
  catalog?: SeedCatalog;
}

export interface SeedResult {
  inserted: number;
  updated: number;
}

const SEED_FIELDS = [
  'name',
  'category',
  'defaultUnit',
  'defaultQuantity',
  'defaultPreparation',
  'isFluidDefault',
  'earliestStage',
  'tags',
] as const satisfies readonly (keyof SeedFoodValues)[];

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function toEntity({ id, seedKey, ...values }: SeedFood): EntityInput<Food> {
  return { id, seedKey, ...values, nameKey: normalizeName(values.name), ...SEED_ROW_DEFAULTS };
}

export class FoodSeedService {
  private readonly catalog: SeedCatalog;

  constructor(private readonly deps: FoodSeedServiceDeps) {
    this.catalog = deps.catalog ?? { version: SEED_VERSION, rows: SEED_FOODS, previous: PREVIOUS_SEED_VALUES };
  }

  async ensureSeeds(): Promise<SeedResult> {
    const { foods, meta, uow } = this.deps;
    const { version, rows, previous } = this.catalog;
    return uow.run(['foods', 'meta', 'changes'], async () => {
      const storedVersion = (await meta.get('seedVersion')) ?? 0;
      const result: SeedResult = { inserted: 0, updated: 0 };
      for (const seed of rows) {
        const existing = await foods.getBySeedKey(seed.seedKey, { includeDeleted: true });
        if (existing === undefined) {
          // A live user food with the same name and no brand (e.g. typed before the first seeding) wins: the seed is
          // skipped while it exists, and that food keeps its settings (review S-2, user decision 2026-10-26).
          const own = await foods.findLiveByKey(normalizeName(seed.name), '');
          if (own !== undefined && own.seedKey === undefined) continue;
          await foods.put(toEntity(seed));
          result.inserted += 1;
        } else if (existing.deletedAt === undefined && storedVersion < version) {
          const patched = this.applyBump(existing, seed, previous[storedVersion]?.[seed.seedKey]);
          if (patched !== undefined) {
            await foods.put(patched);
            result.updated += 1;
          }
        }
      }
      if (storedVersion !== version) await meta.set('seedVersion', version);
      return result;
    });
  }

  /** Fields still equal to the previous seed value take the new value; returns `undefined` when nothing changes. */
  private applyBump(
    existing: Food,
    seed: SeedFood,
    before: Partial<SeedFoodValues> | undefined,
  ): EntityInput<Food> | undefined {
    if (before === undefined) return undefined;
    const next: Record<string, unknown> = { ...existing };
    let changed = false;
    for (const field of SEED_FIELDS) {
      if (!(field in before) || !same(existing[field], before[field]) || same(existing[field], seed[field])) continue;
      if (seed[field] === undefined) delete next[field];
      else next[field] = seed[field];
      changed = true;
    }
    if (!changed) return undefined;
    next.nameKey = normalizeName(String(next.name));
    return next as EntityInput<Food>;
  }
}
