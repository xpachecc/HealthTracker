// Repository contracts (ARCH §11.2). Implementations live in repositories/dexie/; nothing here imports Dexie.
import type { BaseEntity } from '../domain/schemas/common';
import type { DietStageEntry } from '../domain/schemas/diet-stage-entry';
import type { Alert, AlertRelatedType } from '../domain/schemas/alert';
import type { Food } from '../domain/schemas/food';
import type { CustomSymptom } from '../domain/schemas/custom-symptom';
import type { DailyHealth } from '../domain/schemas/daily-health';
import type { Meal } from '../domain/schemas/meal';
import type { PatientProfile } from '../domain/schemas/patient-profile';
import type { Reaction } from '../domain/schemas/reaction';
import type { BackupReason, MetaValues } from '../db/database';
import type { TableName } from '../db/versions/v1';

export type { BackupReason, BaseEntity, TableName };

export interface ReadOptions {
  /** Include soft-deleted rows (tombstones). Default false. */
  includeDeleted?: boolean;
}

/** Fields stamped by the base repository; callers never set them (except an explicit `tz`). */
export type MetadataKey = 'createdAt' | 'updatedAt' | 'tz' | 'schemaVersion' | 'deletedAt';

/** What callers pass to `put`: the entity without metadata; `tz` may be given for the entry's own zone. */
export type EntityInput<T extends BaseEntity> = Omit<T, MetadataKey> & { tz?: string };

/**
 * Contract: every write — including `softDelete` and `restore` — validates the whole stored row against the entity's
 * *current* Zod schema. Therefore any field that an owner spec later makes required MUST come with either a schema
 * `.default()` or a Dexie upgrade that backfills existing rows; otherwise older rows can no longer be deleted or
 * restored (the write rejects with a ZodError and nothing changes). Tombstone writes keep the row's `schemaVersion`.
 */
export interface Repository<T extends BaseEntity> {
  get(id: string, opts?: ReadOptions): Promise<T | undefined>;
  getMany(ids: string[], opts?: ReadOptions): Promise<T[]>;
  /** Validates, stamps `createdAt` (insert only), `updatedAt`, `tz`, `schemaVersion`, and appends one change row. */
  put(entity: EntityInput<T>): Promise<T>;
  /**
   * Sets `deletedAt` (= `at` when given, so an owner and its dependents share one timestamp — ADR-0003 rev; else now);
   * change row `op: 'delete'`. Never hard-deletes.
   */
  softDelete(id: string, at?: string): Promise<void>;
  /** Clears `deletedAt`; change row `op: 'restore'`. */
  restore(id: string): Promise<void>;
  /**
   * Import/sync path: validates every row first (all or nothing), one change row per row, no events.
   * `preserveTimestamps: true` writes rows exactly as given (incl. `deletedAt`). With `false`, metadata is restamped
   * like `put`: an incoming `deletedAt` is applied, but an existing local tombstone is KEPT even when the incoming row
   * is live (provisional — spec 007 sets the merge rule, LWW per ADR-0006).
   */
  bulkUpsert(entities: T[], opts: { preserveTimestamps: boolean }): Promise<void>;
  all(opts?: ReadOptions): Promise<T[]>;
}

export interface SingletonRepository<T extends BaseEntity> {
  get(): Promise<T | undefined>;
  put(entity: EntityInput<T>): Promise<T>;
}

/** PatientProfile singleton (id `"patient-profile"`, DATA_MODEL §3.1); `get()` is `undefined` until setup creates it. */
export type ProfileRepository = SingletonRepository<PatientProfile>;

/** Diet-stage history (spec 003, DATA_MODEL §3.3). History is small (< 100 rows), so services load it whole. */
export interface DietStageEntriesRepository extends Repository<DietStageEntry> {
  /** Live entries ordered by `startedAt` (oldest first); tombstones excluded. */
  listLive(): Promise<DietStageEntry[]>;
  /** The live entry without `endedAt` (current stage), or `undefined` when no stage is set. */
  getOpen(): Promise<DietStageEntry | undefined>;
}

/** Food catalog (spec 004 §Technical Design, DATA_MODEL §3.4). "Live" = not soft-deleted; hidden foods are live. */
export interface FoodsRepository extends Repository<Food> {
  /** The live food (hidden or not) with this `nameKey` and normalized brand (`''` = no brand), if any. */
  findLiveByKey(nameKey: string, brandKey: string): Promise<Food | undefined>;
  /** Live, non-hidden foods that have been used, newest `lastUsedAt` first, at most `limit`. */
  listRecent(limit: number): Promise<Food[]>;
  /** Live, non-hidden favorites. */
  listFavorites(): Promise<Food[]>;
  /** Every live, non-hidden food (search list, spec 004 §B6). */
  listAllLive(): Promise<Food[]>;
  getBySeedKey(seedKey: string, opts?: ReadOptions): Promise<Food | undefined>;
}

/** What callers pass to `MealsRepository.put`: `localDate` and `foodIds` are derived by the repository and ignored if given. */
export type MealWriteInput = Omit<EntityInput<Meal>, 'localDate' | 'foodIds'> &
  Partial<Pick<Meal, 'localDate' | 'foodIds'>>;

/** Meals (spec 004, ADR-0007). Every write derives `localDate` (from `eatenAt` + `tz`) and `foodIds` (from items). */
export interface MealsRepository extends Repository<Meal> {
  put(entity: MealWriteInput): Promise<Meal>;
  listByLocalDate(localDate: string, opts?: ReadOptions): Promise<Meal[]>;
  /** Newest local days with a live row, at most `limit`, newest first (Journal, spec 016). */
  newestLocalDates(limit: number): Promise<string[]>;
  /** Meals with `from ≤ eatenAt ≤ to` (ISO instants), oldest first. */
  listBetween(from: string, to: string, opts?: ReadOptions): Promise<Meal[]>;
  /** Meals containing the food (index `*foodIds`). */
  listByFood(foodId: string, opts?: ReadOptions): Promise<Meal[]>;
  /**
   * Reaction meal suggestions (spec 005 B2, AC2): live meals of any type with `observedAt − windowMinutes ≤ eatenAt ≤
   * observedAt` (instant arithmetic), newest first.
   */
  listSuggestions(observedAt: string, windowMinutes: number): Promise<Meal[]>;
  /**
   * "Earlier meal…" page (spec 005 B2, AC4): live meals with `eatenAt < before`, grouped by `localDate`, newest day and
   * meal first, at most `days` local days; no lower bound. `nextBefore` continues with the next older day.
   */
  listEarlierByDay(before: string, days: number): Promise<EarlierMealsPage>;
}

export interface EarlierMealsPage {
  days: { localDate: string; meals: Meal[] }[];
  /** Pass as `before` for the next page; absent when no older meal exists. */
  nextBefore?: string;
}

/** Reactions (spec 005 §Technical Design, DATA_MODEL §3.7). Writes only via ReactionService. */
export interface ReactionsRepository extends Repository<Reaction> {
  /** Reactions of a local day, oldest `observedAt` first. */
  listByLocalDate(localDate: string, opts?: ReadOptions): Promise<Reaction[]>;
  /** Newest local days with a live row, at most `limit`, newest first (Journal, spec 016). */
  newestLocalDates(limit: number): Promise<string[]>;
  /** Reactions with `from ≤ observedAt ≤ to` (ISO instants), oldest first. */
  listBetween(from: string, to: string, opts?: ReadOptions): Promise<Reaction[]>;
  /** Reactions that list the meal in `mealIds` (index `*mealIds`), oldest first. */
  listByMeal(mealId: string, opts?: ReadOptions): Promise<Reaction[]>;
  /** Members of a symptom group: same `observedAt` (index) and `entryGroupId` (DATA_MODEL §4). */
  listGroup(entryGroupId: string, observedAt: string, opts?: ReadOptions): Promise<Reaction[]>;
}

/** Custom symptoms (spec 005 B8, DATA_MODEL §3.8). Writes only via CustomSymptomService / ReactionService. */
export interface CustomSymptomsRepository extends Repository<CustomSymptom> {
  /** The live custom symptom with this `nameKey`, if any. */
  findByNameKey(nameKey: string): Promise<CustomSymptom | undefined>;
}

/**
 * Daily check-ins (spec 006 §Technical Design, DATA_MODEL §3.9). One live row per `localDate` (the index is not unique,
 * so the repository enforces it). Writes only via DailyHealthService.
 */
export interface DailyHealthRepository extends Repository<DailyHealth> {
  /** Newest local days with a live row, at most `limit`, newest first (Journal, spec 016). */
  newestLocalDates(limit: number): Promise<string[]>;
  /**
   * The live row of `localDate`; with `includeDeleted`, the live row or else the most recently updated tombstone of
   * that date (the one `upsertByLocalDate` revives).
   */
  getByLocalDate(localDate: string, opts?: ReadOptions): Promise<DailyHealth | undefined>;
  /** Live rows with `fromDate ≤ localDate ≤ toDate` (inclusive), oldest date first. */
  listBetween(fromDate: string, toDate: string, opts?: ReadOptions): Promise<DailyHealth[]>;
  /**
   * In one transaction: writes `row` onto the date's live row (keeping that row's `id`, `createdAt`, `tz`), else revives
   * the date's tombstone (same `id`, `deletedAt` removed), else inserts `row` as given. One change row (`put`).
   */
  upsertByLocalDate(row: EntityInput<DailyHealth>): Promise<DailyHealth>;
}

/** Alerts (spec 004 §B9, DATA_MODEL §3.12). */
export interface AlertsRepository extends Repository<Alert> {
  listForRelated(relatedType: AlertRelatedType, relatedId: string, opts?: ReadOptions): Promise<Alert[]>;
  listUnread(): Promise<Alert[]>;
  /**
   * Alerts owned by the meal: `relatedType: 'meal'` for the meal and the `meal_item` alerts of its items, looked up by
   * the item ids on `[relatedType+relatedId]` (review 004 S-1: no scan of every item alert).
   */
  listForMeal(
    meal: Pick<Meal, 'id'> & { items: readonly Pick<Meal['items'][number], 'id'>[] },
    opts?: ReadOptions,
  ): Promise<Alert[]>;
  /** Live unread red-flag Alerts, oldest first (Today compact notice, spec 005 AC29). */
  listUnreadRedFlags(): Promise<Alert[]>;
  /** The live red-flag Alert with this `dedupKey` (scan of `kind = red_flag`, spec 005 AC30), if any. */
  findLiveByDedupKey(dedupKey: string): Promise<Alert | undefined>;
}

/** Last completed setup step (spec 002): 0 = none … 5 = care team. */
export type OnboardingStep = 0 | 1 | 2 | 3 | 4 | 5;
export const ONBOARDING_STEPS: readonly OnboardingStep[] = [0, 1, 2, 3, 4, 5];

/** `meta` keys added by spec 002 (DATA_MODEL §3.13). */
export interface ProfileMetaValues {
  onboardingStep: OnboardingStep;
  /** Ids of dismissed Today cards, e.g. `setup.surgeryDate`, `reversal:2026-11-30`. */
  'ui.dismissedCards': string[];
}

/** `meta` keys added by spec 004 (DATA_MODEL §3.13). */
export interface FoodMetaValues {
  /** Seed catalog version last applied by FoodSeedService (`SEED_VERSION`). */
  seedVersion: number;
}

/** `meta` keys added by spec 006 (DM-006-3, DATA_MODEL §3.13). */
export interface CheckInMetaValues {
  /** Instant of the last check-in red-flag evaluation (reconcile bookkeeping, spec 006 AC27). Never exported. */
  lastCheckInEvalAt: string;
}

/** `meta` keys added by spec 007 (DM-007-1, DATA_MODEL §3.13). */
export interface TransferMetaValues {
  /** Instant of the last **successful JSON** export (share or download resolved). Never set by CSV export. */
  lastExportAt: string;
  /** Instant of the last successful restore (DM-007-1). Never exported. */
  lastImportAt: string;
}

/** Every typed `meta` key (spec 001, 002, 004, 006 and 007 keys). */
export type MetaValueMap = MetaValues & ProfileMetaValues & FoodMetaValues & CheckInMetaValues & TransferMetaValues;
export type MetaKey = keyof MetaValueMap;

/** Typed access to the `meta` infrastructure table (not change-logged, never exported). Writes join an enclosing UnitOfWork that lists `meta`. */
export interface MetaStore {
  get<K extends MetaKey>(key: K): Promise<MetaValueMap[K] | undefined>;
  set<K extends MetaKey>(key: K, value: MetaValueMap[K]): Promise<void>;
}

/**
 * Runs `fn` in one read-write transaction over `tables` (the `changes` table is always added, because every
 * repository write appends a change row); repository writes inside it join that transaction.
 */
export interface UnitOfWork {
  run<R>(tables: readonly TableName[], fn: () => Promise<R>): Promise<R>;
}

/** UnitOfWork with the bulk clear used only by import Replace (spec 007). */
export interface ClearingUnitOfWork extends UnitOfWork {
  /** Deletes every row of `tables`. Call inside `run` over the same tables so it commits or rolls back with the writes. */
  clearAll(tables: readonly TableName[]): Promise<void>;
}

/** Structural clock (same shape as the application `Clock` port). */
export interface RepositoryClock {
  now(): Date;
  tz(): string;
}

/** The device ran out of storage quota while writing (UX §7 save-error copy; forms keep their draft). */
export class StorageFullError extends Error {
  override readonly name = 'StorageFullError';
  constructor(options?: { cause?: unknown }) {
    super('Storage is full', options);
  }
}

/** The safety copy before a restore could not be written: storage is full (spec 007 B5). Nothing was changed. */
export class SnapshotSpaceError extends Error {
  override readonly name = 'SnapshotSpaceError';
  constructor(options?: { cause?: unknown }) {
    super('Not enough space for the safety copy', options);
  }
}

/** An internal snapshot in `backups` (DATA_MODEL §3.13, DM-007-2): infrastructure, never exported. */
export interface BackupRecord {
  id: string;
  createdAt: string;
  reason: BackupReason;
  fromDbVersion: number;
  /** Shown in "Undo last restore" (file name / export date). */
  label?: string;
  /** Export envelope of the user tables at snapshot time (unvalidated). */
  payload: unknown;
}

/** Internal snapshots, newest 2 kept across reasons (ADR-0011, spec 007 B5). */
export interface BackupsRepository {
  /** Snapshots the current user tables; rejects with `SnapshotSpaceError` when storage is full. */
  write(reason: BackupReason, opts: { label?: string; appVersion: string }): Promise<BackupRecord>;
  /** The newest backup with this reason, if one is still kept. */
  latest(reason: BackupReason): Promise<BackupRecord | undefined>;
}

export class EntityNotFoundError extends Error {
  override readonly name = 'EntityNotFoundError';
  constructor(
    readonly table: string,
    readonly id: string,
  ) {
    super(`No ${table} row with id ${id}`);
  }
}
