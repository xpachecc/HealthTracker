// ExportService (spec 007 B1/B2, S1/S2): the complete JSON backup and the spreadsheet (CSV zip) export. Reads every user table (tombstones included) in one
// transaction, builds the validated `exportVersion 1` envelope, streams it into a Blob table by table and hands it to
// the FileSink. `meta.lastExportAt` is set only when the share/download resolves; a cancelled share sheet changes
// nothing. Never includes `changes`, `meta`, `drafts`, `secrets`, `backups` or caches (ADR-0006). No network.
import { USER_TABLE_NAMES, type ExportEnvelopeV1 } from '../../domain/schemas/export-envelope';
import { localDateOf } from '../../domain/dates/local-date';
import type { UnitOfWork } from '../../repositories/types';
import type { Clock } from '../ports/clock';
import type { FileSink, FileSinkResult } from '../ports/file-sink';
import type { LabelResolver } from '../ports/label-resolver';
import { LAST_EXPORT_AT, type MetaStore } from '../ports/meta-keys';
import { alertsCsv } from './csv/alerts';
import { careTeamCsv } from './csv/care-team';
import type { CsvFileDef } from './csv/columns';
import { customSymptomsCsv } from './csv/custom-symptoms';
import { dailyHealthCsv } from './csv/daily-health';
import { dietStagesCsv } from './csv/diet-stages';
import { encodeCsvFile } from './csv/encode';
import { exerciseSessionsCsv } from './csv/exercise-sessions';
import { foodsCsv } from './csv/foods';
import { goalsCsv } from './csv/goals';
import { mealItemsCsv } from './csv/meal-items';
import { profileCsv } from './csv/profile';
import { reactionsCsv } from './csv/reactions';
import { README_FILE, buildReadme } from './csv/readme';
import { settingsCsv } from './csv/settings';
import { buildExportEnvelope, envelopeJsonParts, type UserTableRepositories } from './envelope-builder';

export const JSON_MIME = 'application/json';
export const ZIP_MIME = 'application/zip';

/** The CSV files of the zip, in README order (spec 007 §Data "CSV files"). */
export const CSV_FILES: readonly CsvFileDef<never>[] = [
  profileCsv,
  careTeamCsv,
  settingsCsv,
  dietStagesCsv,
  foodsCsv,
  mealItemsCsv,
  reactionsCsv,
  customSymptomsCsv,
  dailyHealthCsv,
  exerciseSessionsCsv,
  goalsCsv,
  alertsCsv,
] as readonly CsvFileDef<unknown>[] as readonly CsvFileDef<never>[];

export interface ExportResult {
  status: FileSinkResult;
  fileName: string;
}

/** The file couldn't be created or handed over (UI: "Couldn't create the file. Your data is unchanged. Try again?"). */
export class ExportFailedError extends Error {
  override readonly name = 'ExportFailedError';
  constructor(options?: { cause?: unknown }) {
    super('Export failed', options);
  }
}

export interface ExportServiceDeps {
  repos: UserTableRepositories;
  meta: MetaStore;
  uow: UnitOfWork;
  fileSink: FileSink;
  labels: LabelResolver;
  clock: Clock;
  appVersion: string;
  dbVersion: number;
}

export class ExportService {
  constructor(private readonly deps: ExportServiceDeps) {}

  /** Current data as a validated envelope, read in one transaction over the user tables. */
  buildEnvelope(): Promise<ExportEnvelopeV1> {
    const { repos, clock, appVersion, dbVersion, uow } = this.deps;
    return uow.run(USER_TABLE_NAMES, () => buildExportEnvelope({ repos, clock, appVersion, dbVersion }));
  }

  /** `healthtracker-backup-<local YYYY-MM-DD>.json` — never any health data in the name. */
  backupFileName(): string {
    const { clock } = this.deps;
    return `healthtracker-backup-${localDateOf(clock.now(), clock.tz())}.json`;
  }

  async exportJson(): Promise<ExportResult> {
    const fileName = this.backupFileName();
    let status: FileSinkResult;
    try {
      const envelope = await this.buildEnvelope();
      const blob = new Blob(envelopeJsonParts(envelope), { type: JSON_MIME });
      status = await this.deps.fileSink.save({ name: fileName, mime: JSON_MIME, blob });
    } catch (error) {
      throw new ExportFailedError({ cause: error });
    }
    if (status !== 'cancelled') await this.deps.meta.set(LAST_EXPORT_AT, this.deps.clock.now().toISOString());
    return { status, fileName };
  }

  /** README text and CSV contents of the spreadsheet export, keyed by file name (zip order). */
  async buildCsvFiles(): Promise<[name: string, content: string][]> {
    const envelope = await this.buildEnvelope();
    const { labels } = this.deps;
    const source = { tables: envelope.tables, now: new Date(envelope.exportedAt), tz: envelope.exportedTz };
    const readme = buildReadme({
      tables: envelope.tables,
      exportedAt: envelope.exportedAt,
      exportedTz: envelope.exportedTz,
      appVersion: envelope.appVersion,
      labels,
    });
    return [
      [README_FILE, readme],
      ...CSV_FILES.map((def) => [def.file, encodeCsvFile(def, source, { labels })] as [string, string]),
    ];
  }

  /**
   * The spreadsheet zip `healthtracker-export-<local date>.zip` (`fflate`, loaded on first use so it stays out of the
   * initial bundle). Never touches `meta.lastExportAt`: a CSV export is not a restorable backup (AC13).
   */
  async exportCsv(): Promise<ExportResult> {
    const { clock } = this.deps;
    const fileName = `healthtracker-export-${localDateOf(clock.now(), clock.tz())}.zip`;
    try {
      const [files, { strToU8, zipSync }] = await Promise.all([this.buildCsvFiles(), import('fflate')]);
      const zipped = zipSync(Object.fromEntries(files.map(([name, content]) => [name, strToU8(content)])), {
        level: 6,
      });
      const blob = new Blob([zipped], { type: ZIP_MIME });
      return { status: await this.deps.fileSink.save({ name: fileName, mime: ZIP_MIME, blob }), fileName };
    } catch (error) {
      throw new ExportFailedError({ cause: error });
    }
  }
}
