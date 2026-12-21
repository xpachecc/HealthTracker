// Spec 004 §Data "Seed catalog", DM-004-7, AC16, AC22: the shipped seed rows, their fixed ids and vocabularies.
import { describe, expect, it } from 'vitest';
import { FoodSchema } from '../schemas/food';
import { STAGE_CODES } from './diet-stages';
import { FOOD_CATEGORY_CODES } from './food-categories';
import { isBuiltInFoodTag } from './food-tags';
import { PREPARATION_CODES } from './preparations';
import { PREVIOUS_SEED_VALUES, SEED_FOODS, SEED_ROW_DEFAULTS, SEED_VERSION } from './seed-foods';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/**
 * LOCKED (DM-004-7): seed ids are a permanent merge-identity contract. Never edit an existing entry; a new seed row
 * appends a new fixed id here and in seed-foods.ts.
 */
const LOCKED_IDS: Record<string, string> = {
  water: '777a70d2-a552-4644-a44b-17f7cf9d1981',
  broth_chicken: '61f505ed-88e4-4e94-838b-cb37c8882255',
  broth_beef: '31b881fb-0156-4b7d-881e-1c156e8a4cd8',
  broth_vegetable: 'eae8fa97-065e-42c7-9386-13701d3ae921',
  gelatin_plain: 'b877e93a-13d7-4bd7-9d6c-d1f47c9644e1',
  juice_apple: 'be5c8b1a-c58b-47ed-a5ef-b01f9ad71600',
  juice_white_grape: '4b00eb54-bdf0-405c-b228-68136c4b4d3b',
  ice_pop: '0b0f4228-8861-45a1-b2fb-277c93639f7b',
  tea_herbal: 'f9a99752-6a0b-4a33-822d-6d58438c303a',
  electrolyte_drink: 'b1591bc9-ec16-4168-9d07-86bac84df7b1',
  milk: '0a93187f-9b8a-4187-b416-71478e67b840',
  yogurt_drink: '0be35973-fa28-4dd4-a0cc-970c97136a42',
  soup_cream_strained: '3b3dd19b-9366-4ed9-8a0e-8fbc15eae443',
  cereal_cream_of_wheat: '602746df-6c7a-4c2c-bba8-22ef4ba2224a',
  cereal_cream_of_rice: '642972b6-f145-49fb-b70e-babe3f4f2a8d',
  ice_cream: 'bb974da4-98d2-4593-a0bd-bc0e84917ae1',
  pudding: 'b7487d6b-cd8b-41ac-919b-3a148df99eed',
  milkshake: '09081ac6-1ac1-4395-8351-136d63306893',
  oral_supplement: '2be84fec-188a-4b99-8482-393f3fea55a0',
  chicken_pureed: 'd335a7c8-41fb-4e00-97a0-717ac7538bee',
  beef_pureed: '5cb68ccb-c371-4fe9-b45c-8773f5d83ddc',
  potatoes_mashed_smooth: '8a4a032b-8d93-4e1a-b3b5-025a0c51e58a',
  carrots_pureed: '687d04e7-5108-4149-a65d-acdabb9bb7b6',
  squash_pureed: '61a77ac3-169a-44bc-ab49-d27c0cdc6aa5',
  applesauce: 'a14183fd-62b7-4b12-b72e-039de53d5fe0',
  peaches_pureed: '11acddce-b5a3-4f50-aaf3-ebd533184cdf',
  yogurt_smooth: 'd3b79d2a-4e99-4f63-b022-a419bc9d2970',
  beans_refried_strained: '8fc567a2-3c28-491b-b24f-243a3f5e0492',
  hummus_smooth: '901c56a4-9566-4317-9d99-868b38971c69',
  beef_ground_gravy: 'eb3a1fcc-44ec-4757-9776-e236a1fc9ea9',
  chicken_chopped_gravy: '8782bed4-f0a9-4a83-8986-8de6179c8bd7',
  fish_soft: '52c023cc-61d8-4c16-a1ce-ef78dc229524',
  eggs_scrambled: '105e023c-863a-42d6-b50d-de905a728bb7',
  carrots_cooked_soft: 'cd2a30b3-8db9-4f5f-b96f-4ec013d93ce7',
  green_beans_cooked_soft: '9abf74fb-e719-4976-a7a5-02ee15feaa3b',
  peaches_canned: '722a562d-7ea4-4bd4-98b3-8f1e0000732c',
  pears_canned: '99bdf99e-95e4-4bfc-a645-3a193b6db0d8',
  pasta_soft: 'c25b5959-09a4-45b0-842a-7c8b28fbc031',
  rice_white: '7c64ddfe-f0eb-446d-8469-ae08505dad34',
  banana: '8f1a1e13-050d-4020-9658-3b98ba3962db',
  bread_white: 'c6daebd4-39fc-4d39-93ab-baa235f708f8',
  chicken_tender: '5e10257a-a937-40ad-8bd8-a3a9f3a7e6b8',
  zucchini_peeled_cooked: 'fbd39306-687e-4d80-b346-c486649c040d',
  apple_peeled_cooked: '8fabd6e6-916e-4be6-b54c-d6facf785764',
  apple_raw: 'afc944ad-9347-49af-9e52-db339bba9669',
  salad_greens: '110e9ff2-efa3-4b52-a213-853e8b8b787c',
  carrots_raw: 'f1d699c5-78fa-4000-94cb-0565a9d16f56',
  bread_whole_wheat: '8d6ff40b-538e-4f23-a7b5-3d1f540c9703',
  rice_brown: '80035898-19ed-45f1-bd66-5416fa88deba',
  popcorn: '9b524766-70d1-457f-8007-1e2280b5ec82',
  nuts_mixed: 'f239e80f-f575-4ea7-b2cb-847a51c8bb39',
  beans_whole: '7ca8d9a9-82c6-4b7b-82d0-10c7b9a5db3c',
};

describe('seed food catalog (SEED_VERSION 1)', () => {
  it('is version 1 with an empty previous-values map', () => {
    expect(SEED_VERSION).toBe(1);
    expect(PREVIOUS_SEED_VALUES).toEqual({});
  });

  it('has the 52 rows of the spec, in order', () => {
    expect(SEED_FOODS).toHaveLength(52);
    expect(SEED_FOODS.map((row) => row.seedKey)).toEqual(Object.keys(LOCKED_IDS));
  });

  it('ids are unique, valid UUID v4 and locked per seedKey', () => {
    const ids = SEED_FOODS.map((row) => row.id);
    expect(new Set(ids).size).toBe(52);
    for (const id of ids) expect(id).toMatch(UUID_V4);
    expect(Object.fromEntries(SEED_FOODS.map((row) => [row.seedKey, row.id]))).toEqual(LOCKED_IDS);
  });

  it('seedKeys are unique', () => {
    expect(new Set(SEED_FOODS.map((row) => row.seedKey)).size).toBe(52);
  });

  it('every row parses as a Food with the seed defaults', () => {
    for (const row of SEED_FOODS) {
      const candidate = {
        ...row,
        ...SEED_ROW_DEFAULTS,
        // nameKey is derived at seeding time (normalizeName, 004-B1/C3); any non-empty key satisfies the schema here.
        nameKey: row.name.toLowerCase(),
        createdAt: '2026-10-24T13:05:00.000Z',
        updatedAt: '2026-10-24T13:05:00.000Z',
        tz: 'America/Chicago',
        schemaVersion: 1,
      };
      const result = FoodSchema.safeParse(candidate);
      expect(result.success, row.seedKey).toBe(true);
    }
    expect(SEED_ROW_DEFAULTS).toEqual({ tolerance: 'not_tried', isFavorite: false, useCount: 0 });
  });

  it('carries no nutrition, ml, tolerance or usage fields', () => {
    const allowed = [
      'id',
      'seedKey',
      'name',
      'category',
      'defaultUnit',
      'defaultQuantity',
      'defaultPreparation',
      'isFluidDefault',
      'earliestStage',
      'tags',
    ];
    for (const row of SEED_FOODS) {
      for (const key of Object.keys(row)) expect(allowed, `${row.seedKey}.${key}`).toContain(key);
      expect(row).not.toHaveProperty('proteinGPerUnit');
      expect(row).not.toHaveProperty('fiberGPerUnit');
      expect(row).not.toHaveProperty('mlPerUnit');
    }
  });

  it('categories, tags, preparations and stages come from the vocabularies', () => {
    for (const row of SEED_FOODS) {
      expect(FOOD_CATEGORY_CODES).toContain(row.category);
      expect(STAGE_CODES).toContain(row.earliestStage);
      for (const tag of row.tags) expect(isBuiltInFoodTag(tag), `${row.seedKey}:${tag}`).toBe(true);
      if (row.defaultPreparation !== undefined) expect(PREPARATION_CODES).toContain(row.defaultPreparation);
    }
  });

  it('spot-checks rows used by the acceptance criteria', () => {
    const bySeedKey = (key: string) => SEED_FOODS.find((row) => row.seedKey === key);
    // AC16: "Apple, raw with skin" is usually introduced at Regular.
    expect(bySeedKey('apple_raw')).toMatchObject({ name: 'Apple, raw with skin', earliestStage: 'regular' });
    // AC22: Milk carries the lactose tag.
    expect(bySeedKey('milk')).toMatchObject({ name: 'Milk', tags: ['dairy', 'lactose'], isFluidDefault: true });
    // AC23: Chicken, pureed carries the poultry tag.
    expect(bySeedKey('chicken_pureed')?.tags).toEqual(['poultry']);
    // AC24: Scrambled eggs are a Soft-stage food with no default preparation.
    expect(bySeedKey('eggs_scrambled')).toMatchObject({ earliestStage: 'soft' });
    expect(bySeedKey('eggs_scrambled')).not.toHaveProperty('defaultPreparation');
    // AC19 uses water; AC42 ice pop has no ml per unit.
    expect(bySeedKey('water')).toMatchObject({
      defaultUnit: 'fl_oz',
      defaultQuantity: 8,
      earliestStage: 'clear_liquid',
    });
    expect(bySeedKey('ice_pop')).toMatchObject({ defaultUnit: 'piece', isFluidDefault: true });
  });

  it('rows without a default preparation are exactly the three "—" rows', () => {
    expect(SEED_FOODS.filter((row) => row.defaultPreparation === undefined).map((row) => row.seedKey)).toEqual([
      'beef_ground_gravy',
      'chicken_chopped_gravy',
      'eggs_scrambled',
    ]);
  });
});
