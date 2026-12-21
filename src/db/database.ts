import Dexie, { type DexieOptions, type Table } from 'dexie';
import type {
  Alert,
  CustomSymptom,
  DailyHealth,
  DietStageEntry,
  ExerciseSession,
  Food,
  Goal,
  Meal,
  PatientProfile,
  Reaction,
  Settings,
} from '../domain/schemas';
import { DB_NAME, stores, version } from './versions/v1';

export type ChangeOp = 'put' | 'delete' | 'restore';

/** Change log row (DATA_MODEL §3.13), written in the same transaction as the entity write. */
export interface ChangeRow {
  seq?: number;
  entity: string;
  entityId: string;
  op: ChangeOp;
  at: string;
  deviceId: string;
}

export interface MigrationLogEntry {
  from: number;
  to: number;
  at: string;
  ok: boolean;
}

/** Typed `meta` keys written by spec 001. */
export interface MetaValues {
  deviceId: string;
  dbCreatedAt: string;
  storagePersisted: boolean;
  migrationLog: MigrationLogEntry[];
}

export interface MetaRow {
  key: string;
  value: unknown;
}

export interface DraftRow {
  key: string;
  formId: string;
  data: unknown;
  updatedAt: string;
}

export interface SecretRow {
  key: string;
  value: unknown;
  iv?: unknown;
}

export type BackupReason = 'pre_migration' | 'pre_import';

export interface BackupRow {
  id: string;
  createdAt: string;
  reason: BackupReason;
  fromDbVersion: number;
  label?: string;
  /** Export envelope of the user tables at snapshot time (not re-validated: it may hold an older shape). */
  payload: unknown;
}

/** The app database. The name is a parameter so tests (and later per-profile DBs) can use their own. */
export class HealthDb extends Dexie {
  // `declare` (not class fields): Dexie defines these table properties itself in version().stores().
  declare profile: Table<PatientProfile, string>;
  declare settings: Table<Settings, string>;
  declare dietStageEntries: Table<DietStageEntry, string>;
  declare foods: Table<Food, string>;
  declare meals: Table<Meal, string>;
  declare reactions: Table<Reaction, string>;
  declare customSymptoms: Table<CustomSymptom, string>;
  declare dailyHealth: Table<DailyHealth, string>;
  declare exerciseSessions: Table<ExerciseSession, string>;
  declare goals: Table<Goal, string>;
  declare alerts: Table<Alert, string>;
  declare changes: Table<ChangeRow, number>;
  declare meta: Table<MetaRow, string>;
  declare drafts: Table<DraftRow, string>;
  declare secrets: Table<SecretRow, string>;
  declare backups: Table<BackupRow, string>;

  constructor(name: string = DB_NAME, options?: DexieOptions) {
    super(name, options);
    this.version(version).stores(stores);
  }
}
