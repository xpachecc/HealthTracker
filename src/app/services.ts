// Composition root (ARCH §3.2): builds AppServices once. Tests build the same object via createTestServices().
import type { Logger } from '../application/events/event-bus';
import { createEventBus, type EventBus } from '../application/events/event-bus';
import type { DomainEvent } from '../application/events/domain-events';
import type { FlagReader } from '../application/modules/feature-flags';
import { createModuleRegistry, type LoadableModuleRegistry } from '../application/modules/module-registry';
import type { Clock } from '../application/ports/clock';
import type { FilePicker } from '../application/ports/file-picker';
import type { FileSink } from '../application/ports/file-sink';
import type { IdGenerator } from '../application/ports/ids';
import type { LabelResolver } from '../application/ports/label-resolver';
import type { TabPresence } from '../application/ports/tab-presence';
import type { StoragePersist } from '../application/ports/storage-persist';
import { createReconciler, type Reconciler } from '../application/reconcile';
import { AlertService } from '../application/alerts/alert-service';
import { FoodSeedService } from '../application/foods/food-seed-service';
import { FoodService } from '../application/foods/food-service';
import { createFoodUsageReconcileJob } from '../application/foods/food-usage-reconcile';
import { MealService } from '../application/meals/meal-service';
import { createCheckInReconcileJob } from '../application/daily-health/checkin-reconcile';
import { DailyHealthService } from '../application/daily-health/daily-health-service';
import { CustomSymptomService } from '../application/reactions/custom-symptom-service';
import { ReactionService } from '../application/reactions/reaction-service';
import { DietStageService } from '../application/services/diet-stage-service';
import { ProfileService } from '../application/services/profile-service';
import { SettingsService } from '../application/services/settings-service';
import { ExportService } from '../application/transfer/export-service';
import { ImportService } from '../application/transfer/import-service';
import { DataService } from '../application/data/data-service';
import { resetAllData } from '../db/reset';
import type { HealthDb } from '../db/database';
import type { UnitOfWork } from '../repositories/types';
import { DexieDietStageEntriesRepository } from '../repositories/dexie/diet-stage-entries-repository';
import { DraftRepository } from '../repositories/dexie/draft-repository';
import { DexieAlertsRepository } from '../repositories/dexie/alerts-repository';
import { DexieCustomSymptomsRepository } from '../repositories/dexie/custom-symptoms-repository';
import { DexieDailyHealthRepository } from '../repositories/dexie/daily-health-repository';
import { DexieReactionsRepository } from '../repositories/dexie/reactions-repository';
import { DexieFoodsRepository } from '../repositories/dexie/foods-repository';
import { DexieMealsRepository } from '../repositories/dexie/meals-repository';
import { MetaRepository } from '../repositories/dexie/meta-repository';
import { DexieProfileRepository } from '../repositories/dexie/profile-repository';
import { SettingsRepository } from '../repositories/dexie/settings-repository';
import { DexieUnitOfWork } from '../repositories/dexie/unit-of-work';
import { DexieRepository } from '../repositories/dexie/base-repository';
import { DexieBackupsRepository } from '../repositories/dexie/backups-repository';
import { ExerciseSessionSchema, type ExerciseSession } from '../domain/schemas/exercise-session';
import { GoalSchema, type Goal } from '../domain/schemas/goal';
import { createFilePicker } from '../infra/file-picker';
import { createFileSink } from '../infra/file-sink';
import { createStoragePersist } from '../infra/storage-persist';
import { createTabPresence } from '../infra/tab-presence';
import { reactionStrings } from '../features/reactions';
import { createLabelResolver } from './label-resolver';
import { moduleDefinitions } from './modules';

export interface AppEnv {
  /** Device locale, e.g. `navigator.language`. */
  locale: string;
  appVersion: string;
  flags: FlagReader;
  log?: Logger;
}

export interface AppServices {
  clock: Clock;
  ids: IdGenerator;
  env: AppEnv;
  uow: UnitOfWork;
  events: EventBus<DomainEvent>;
  modules: LoadableModuleRegistry;
  reconciler: Reconciler;
  storagePersist: StoragePersist;
  /** Share sheet / download for exports (spec 007). */
  fileSink: FileSink;
  /** File chooser for restore (spec 007). */
  filePicker: FilePicker;
  /** Code → label for CSV export (spec 007). */
  labels: LabelResolver;
  /** Other open app tabs (delete-all guard, final review B-1); `register()` is called at bootstrap. */
  tabs: TabPresence;
  repos: {
    /** Profile singleton: reads for hooks, the first-run guard and module defaults; writes only via ProfileService. */
    profile: DexieProfileRepository;
    settings: SettingsRepository;
    meta: MetaRepository;
    drafts: DraftRepository;
    /** Diet-stage history: reads for hooks; writes only via DietStageService (spec 003). */
    dietStages: DexieDietStageEntriesRepository;
    /** Food catalog: reads for hooks; writes only via FoodService / FoodSeedService (spec 004). */
    foods: DexieFoodsRepository;
    /** Meals: reads for hooks; writes only via MealService (spec 004). */
    meals: DexieMealsRepository;
    /** Alerts: reads for hooks; writes only via services (spec 004 stage notes; 005/006 red flags). */
    alerts: DexieAlertsRepository;
    /** Reactions: reads for hooks; writes only via ReactionService (spec 005). */
    reactions: DexieReactionsRepository;
    /** Custom symptoms: reads for hooks; writes only via CustomSymptomService / ReactionService (spec 005). */
    customSymptoms: DexieCustomSymptomsRepository;
    /** Daily check-ins: reads for hooks; writes only via DailyHealthService (spec 006). */
    dailyHealth: DexieDailyHealthRepository;
    /** v2 tables (specs 008/009, stub schemas in v1): read for export only. */
    exerciseSessions: DexieRepository<ExerciseSession>;
    goals: DexieRepository<Goal>;
    /** Internal snapshots (`backups`): written only by db/open (pre-migration) and ImportService (pre-import). */
    backups: DexieBackupsRepository;
  };
  services: {
    settings: SettingsService;
    profile: ProfileService;
    dietStages: DietStageService;
    foodSeeds: FoodSeedService;
    foods: FoodService;
    meals: MealService;
    alerts: AlertService;
    customSymptoms: CustomSymptomService;
    reactions: ReactionService;
    dailyHealth: DailyHealthService;
    /** JSON backup and CSV export (spec 007). */
    export: ExportService;
    /** Restore from a JSON backup: inspect → commit, undo (spec 007). */
    import: ImportService;
    /** "Delete all my data" (spec 007 S7). */
    data: DataService;
  };
}

export interface CreateAppServicesInput {
  db: HealthDb;
  clock: Clock;
  ids: IdGenerator;
  env: AppEnv;
  /** Port overrides (tests); defaults are the browser adapters. */
  ports?: Partial<Pick<AppServices, 'fileSink' | 'filePicker' | 'labels' | 'tabs'>>;
}

/** `db` must already be open (db/open.ts ensures `meta.deviceId`). */
export async function createAppServices({ db, clock, ids, env, ports = {} }: CreateAppServicesInput): Promise<AppServices> {
  const meta = new MetaRepository(db);
  const deviceId = await meta.get('deviceId');
  if (deviceId === undefined) throw new Error('Database is not initialised (meta.deviceId missing)');

  const events = createEventBus<DomainEvent>(env.log);
  const uow = new DexieUnitOfWork(db);
  const settings = new SettingsRepository({ db, clock, deviceId }, env.locale);
  const drafts = new DraftRepository(db, clock);
  const profile = new DexieProfileRepository({ db, clock, deviceId });
  const dietStages = new DexieDietStageEntriesRepository({ db, clock, deviceId });
  const foods = new DexieFoodsRepository({ db, clock, deviceId });
  const meals = new DexieMealsRepository({ db, clock, deviceId });
  const alerts = new DexieAlertsRepository({ db, clock, deviceId });
  const reactions = new DexieReactionsRepository({ db, clock, deviceId });
  const customSymptoms = new DexieCustomSymptomsRepository({ db, clock, deviceId });
  const dailyHealth = new DexieDailyHealthRepository({ db, clock, deviceId });
  const exerciseSessions = new DexieRepository<ExerciseSession>(
    { db, clock, deviceId },
    { table: 'exerciseSessions', schema: ExerciseSessionSchema, schemaVersion: 1 },
  );
  const goals = new DexieRepository<Goal>({ db, clock, deviceId }, { table: 'goals', schema: GoalSchema, schemaVersion: 1 });

  const modules = createModuleRegistry({
    definitions: moduleDefinitions,
    flags: env.flags,
    bus: events,
    loadState: async () => ({ modules: (await settings.get()).modules, profile: await profile.get() }),
    log: env.log,
  });
  await modules.refresh();
  const reconciler = createReconciler({ modules, log: env.log });
  const storagePersist = createStoragePersist({ recordResult: (persisted) => meta.set('storagePersisted', persisted) });

  const dietStageService = new DietStageService({ dietStages, uow, events, clock, ids });
  // Spec 003 AC29: repair the stage history after an import and on app start (user decision 2026-10-25: durable if
  // the post-import run was missed); idempotent, writes nothing when the history is valid. Job of the `diet` module.
  reconciler.register({
    id: 'diet.repairHistory',
    moduleId: 'diet',
    run: async (trigger) => {
      if (trigger === 'import.completed' || trigger === 'app.started') await dietStageService.repairAfterImport();
    },
  });
  const foodSeedService = new FoodSeedService({ foods, meta, uow });
  // Spec 004 seeding rules: ensure the seed catalog on app start and after an import. Job of the `meals` module.
  reconciler.register({
    id: 'meals.ensureSeeds',
    moduleId: 'meals',
    run: async (trigger) => {
      if (trigger === 'import.completed' || trigger === 'app.started') await foodSeedService.ensureSeeds();
    },
  });
  // Spec 007 AC26: recompute food usage from the live meals after an import (master-plan spec-gap default).
  reconciler.register(createFoodUsageReconcileJob({ foods, meals, uow }));
  const profileService = new ProfileService({ profile, settings, meta, uow, events, clock, ids });
  const foodService = new FoodService({ foods, meals, uow, ids, clock, events });
  const mealService = new MealService({
    foods,
    meals,
    alerts,
    dietStages,
    profile,
    foodService,
    uow,
    events,
    clock,
    ids,
  });
  const customSymptomService = new CustomSymptomService({
    customSymptoms,
    reactions,
    uow,
    clock,
    ids,
    builtInLabels: reactionStrings.symptom,
  });
  const dailyHealthService = new DailyHealthService({
    dailyHealth,
    alerts,
    reactions,
    customSymptoms,
    meta,
    modules,
    uow,
    events,
    clock,
    ids,
  });
  // Spec 006 AC27: evaluate check-in red flags missed by an app kill, on app start and day rollover.
  reconciler.register(createCheckInReconcileJob({ dailyHealth, service: dailyHealthService }));
  events.on('import.completed', () => {
    // Failures are logged per job inside the reconciler.
    reconciler.run('import.completed').catch(() => undefined);
  });

  const fileSink = ports.fileSink ?? createFileSink();
  const tabs = ports.tabs ?? createTabPresence();
  const labels = ports.labels ?? createLabelResolver();
  const backups = new DexieBackupsRepository({ db, clock, ids });
  const transferRepos = {
    profile,
    settings,
    dietStageEntries: dietStages,
    foods,
    meals,
    reactions,
    customSymptoms,
    dailyHealth,
    exerciseSessions,
    goals,
    alerts,
  };
  const exportService = new ExportService({
    repos: transferRepos,
    meta,
    uow,
    fileSink,
    labels,
    clock,
    appVersion: env.appVersion,
    dbVersion: db.verno,
  });

  return {
    clock,
    ids,
    env,
    uow,
    events,
    modules,
    reconciler,
    storagePersist,
    fileSink,
    tabs,
    filePicker: ports.filePicker ?? createFilePicker(),
    labels,
    repos: {
      profile,
      settings,
      meta,
      drafts,
      dietStages,
      foods,
      meals,
      alerts,
      reactions,
      customSymptoms,
      dailyHealth,
      exerciseSessions,
      goals,
      backups,
    },
    services: {
      settings: new SettingsService({ settings, uow, events }),
      profile: profileService,
      dietStages: dietStageService,
      foodSeeds: foodSeedService,
      foods: foodService,
      meals: mealService,
      alerts: new AlertService({ alerts, uow, clock }),
      customSymptoms: customSymptomService,
      reactions: new ReactionService({
        reactions,
        customSymptoms,
        meals,
        alerts,
        dailyHealth,
        modules,
        customSymptomService,
        uow,
        events,
        clock,
        ids,
      }),
      dailyHealth: dailyHealthService,
      export: exportService,
      data: new DataService({
        othersOpen: () => tabs.othersOpen(),
        reset: () => resetAllData(db),
        replaceLocation: (path) => globalThis.location.replace(`${import.meta.env.BASE_URL.replace(/\/$/, '')}${path}`),
      }),
      import: new ImportService({
        exporter: exportService,
        drafts,
        repos: transferRepos,
        backups,
        uow,
        meta,
        events,
        onboarding: profileService,
        clock,
        appVersion: env.appVersion,
      }),
    },
  };
}
