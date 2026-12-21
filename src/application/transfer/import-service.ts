// ImportService (spec 007 B3, S3–S6). `inspect` runs steps 1–6 — read (≤ 50 MB) → parse → detect → upgrade →
// normalize → validate → plan — and writes nothing: the preview is shown and the user confirms before any commit.
// `commit` runs steps 8–10: the optional user-facing backup export, the mandatory `pre_import` snapshot, one atomic `rw`
// transaction (any failure rolls everything back), then `meta.lastImportAt`, the landing route and `import.completed`
// (reconcile jobs: stage-history repair, seeds, food usage, recent red flags).
import { normalize } from '../../domain/merge/normalize';
import { planMerge, planReplace, type ImportPlan } from '../../domain/merge/plan';
import { crossValidate, type ImportMode, type ImportProblem } from '../../domain/merge/validate';
import { USER_TABLE_NAMES, type ExportEnvelopeV1, type UserTableName } from '../../domain/schemas/export-envelope';
import { SnapshotSpaceError, type BackupsRepository, type ClearingUnitOfWork } from '../../repositories/types';
import type { DomainEvent } from '../events/domain-events';
import type { EventBus } from '../events/event-bus';
import type { Clock } from '../ports/clock';
import { LAST_IMPORT_AT, type MetaStore } from '../ports/meta-keys';
import { MAX_IMPORT_BYTES, detect, detectParsed } from './detect';
import type { ExportService } from './export-service';
import { buildPreviewModel, hasUserRows, type PreviewCounts, type PreviewModel } from './preview-model';
import { upgrade } from './upgrade';

/** Why a file can't be restored (UI copy per AC15, AC16, AC18). Nothing was changed. */
export type ImportRejection =
  | { kind: 'rejected'; reason: 'invalid' }
  | { kind: 'rejected'; reason: 'newer'; exportVersion: number }
  | { kind: 'rejected'; reason: 'problems'; problems: ImportProblem[]; problemCount: number };

/** A valid file, planned against the device's current data, waiting for the user's confirmation. */
export interface ImportPreview {
  kind: 'preview';
  model: PreviewModel;
  /** The validated, normalized file (current export version). */
  envelope: ExportEnvelopeV1;
  plan: ImportPlan;
}

/** What a confirmed restore did (UI copy per AC22, AC25, B5). */
export type ImportOutcome =
  | { kind: 'restored'; mode: ImportMode; counts: PreviewCounts; route: LandingRoute }
  /** The user-facing backup was cancelled or failed: "Restore cancelled. Nothing was changed." */
  | { kind: 'cancelled' }
  /** The safety copy didn't fit: "Not enough space to make a safety copy…" */
  | { kind: 'no_space' }
  /** "Couldn't restore. Your data is unchanged." */
  | { kind: 'failed' };

/** Where the app goes after a restore (spec 002 AC2; user decision 2026-11-09: no profile → `/setup/surgery`). */
export type LandingRoute = '/today' | '/setup/surgery';

/** The bulk write path of every user table (base repository `bulkUpsert`, ARCH §11.2). */
export interface BulkWriter<T> {
  bulkUpsert(entities: T[], opts: { preserveTimestamps: boolean }): Promise<void>;
}
export type ImportRepositories = { [K in UserTableName]: BulkWriter<ExportEnvelopeV1['tables'][K][number]> };

/**
 * Write order inside the restore transaction: referenced rows first — foods before meals, custom symptoms before
 * reactions (005 impact report) — alerts last.
 */
export const IMPORT_WRITE_ORDER: readonly UserTableName[] = [
  'profile',
  'settings',
  'dietStageEntries',
  'foods',
  'meals',
  'customSymptoms',
  'reactions',
  'dailyHealth',
  'exerciseSessions',
  'goals',
  'alerts',
];

export interface ImportServiceDeps {
  /** Reads every local user table in one transaction; also the "Save a backup of current data first" export. */
  exporter: Pick<ExportService, 'buildEnvelope' | 'exportJson'>;
  drafts: { count(): Promise<number> };
  repos: ImportRepositories;
  backups: BackupsRepository;
  uow: ClearingUnitOfWork;
  meta: MetaStore;
  events: EventBus<DomainEvent>;
  /** Spec 002 AC2: completes onboarding for an imported profile and returns the landing route. */
  onboarding: { ensureOnboardingCompletedAfterImport(): Promise<LandingRoute> };
  clock: Clock;
  appVersion: string;
}

export class ImportService {
  constructor(private readonly deps: ImportServiceDeps) {}

  /** Steps 1–6 of B3; never writes (AC14). */
  async inspect(file: File, mode: ImportMode): Promise<ImportPreview | ImportRejection> {
    if (file.size > MAX_IMPORT_BYTES) return { kind: 'rejected', reason: 'invalid' };
    let text: string;
    try {
      text = await file.text();
    } catch {
      return { kind: 'rejected', reason: 'invalid' };
    }
    const detected = detect(text, file.size);
    if (detected.kind === 'invalid') return { kind: 'rejected', reason: 'invalid' };
    if (detected.kind === 'newer') return { kind: 'rejected', reason: 'newer', exportVersion: detected.exportVersion };

    const candidate = normalize(upgrade(detected.envelope));
    const local = (await this.deps.exporter.buildEnvelope()).tables;
    const validation = crossValidate(candidate, local, mode);
    if (validation.envelope === undefined) {
      return { kind: 'rejected', reason: 'problems', problems: validation.errors, problemCount: validation.errorCount };
    }
    const envelope = validation.envelope;
    const plan =
      mode === 'replace' ? planReplace(envelope) : planMerge(envelope, local, this.deps.clock.now().toISOString());
    const model = buildPreviewModel({
      fileName: file.name,
      formatVersion: detected.exportVersion,
      envelope,
      plan,
      warnings: validation.warnings,
      warningCount: validation.warningCount,
      hasUserRows: hasUserRows(local),
      hasDrafts: (await this.deps.drafts.count()) > 0,
    });
    return { kind: 'preview', model, envelope, plan };
  }

  /** Steps 8–9 of B3 after the user confirmed the preview. */
  async commit(preview: ImportPreview, opts: { userBackupFirst: boolean }): Promise<ImportOutcome> {
    if (opts.userBackupFirst && preview.model.hasUserRows) {
      try {
        const backup = await this.deps.exporter.exportJson();
        if (backup.status === 'cancelled') return { kind: 'cancelled' };
      } catch {
        return { kind: 'cancelled' };
      }
    }
    try {
      await this.deps.backups.write('pre_import', { label: preview.model.fileName, appVersion: this.deps.appVersion });
    } catch (error) {
      return error instanceof SnapshotSpaceError ? { kind: 'no_space' } : { kind: 'failed' };
    }
    const { plan } = preview;
    try {
      if (plan.mode === 'replace') await this.writeReplace(plan.writes);
      else await this.writeMerge(preview.envelope);
    } catch {
      return { kind: 'failed' };
    }
    return { kind: 'restored', mode: plan.mode, counts: preview.model.counts, route: await this.afterCommit(preview) };
  }

  /** The newest `pre_import` backup still kept ("Undo last restore (<date>)"); absent once evicted (AC37). */
  async latestPreImportBackup(): Promise<{ id: string; createdAt: string; label?: string } | undefined> {
    const backup = await this.deps.backups.latest('pre_import');
    if (backup === undefined) return undefined;
    return backup.label === undefined
      ? { id: backup.id, createdAt: backup.createdAt }
      : { id: backup.id, createdAt: backup.createdAt, label: backup.label };
  }

  /**
   * Undo of the last restore (AC36): load the newest `pre_import` payload into memory, save the current data as a new
   * `pre_import` backup (so the undo can be undone), then restore the payload with Replace semantics — upgrade chain,
   * normalization, validation, one atomic transaction.
   */
  async undoLastRestore(): Promise<ImportOutcome> {
    const backup = await this.deps.backups.latest('pre_import');
    if (backup === undefined) return { kind: 'failed' };
    const detected = detectParsed(backup.payload);
    if (detected.kind !== 'ok') return { kind: 'failed' };
    const validation = crossValidate(normalize(upgrade(detected.envelope)), undefined, 'replace');
    const envelope = validation.envelope;
    if (envelope === undefined) return { kind: 'failed' };
    try {
      await this.deps.backups.write('pre_import', { label: backup.label, appVersion: this.deps.appVersion });
    } catch (error) {
      return error instanceof SnapshotSpaceError ? { kind: 'no_space' } : { kind: 'failed' };
    }
    try {
      await this.writeReplace(envelope.tables);
    } catch {
      return { kind: 'failed' };
    }
    const plan = planReplace(envelope);
    const preview: ImportPreview = {
      kind: 'preview',
      envelope,
      plan,
      model: buildPreviewModel({
        fileName: backup.label ?? '',
        formatVersion: detected.exportVersion,
        envelope,
        plan,
        warnings: validation.warnings,
        warningCount: validation.warningCount,
        hasUserRows: true,
        hasDrafts: false,
      }),
    };
    return { kind: 'restored', mode: 'replace', counts: preview.model.counts, route: await this.afterCommit(preview) };
  }

  /** Step 10: bookkeeping, landing route, then the event (after commit, ADR-0010). */
  private async afterCommit(preview: ImportPreview): Promise<LandingRoute> {
    const { meta, clock, onboarding, events } = this.deps;
    const fallback: LandingRoute = preview.model.fileHasProfile ? '/today' : '/setup/surgery';
    let route = fallback;
    try {
      await meta.set(LAST_IMPORT_AT, clock.now().toISOString());
      route = await onboarding.ensureOnboardingCompletedAfterImport();
    } catch {
      // The restore itself is committed; the landing falls back to what the file contained.
    }
    events.emit({ type: 'import.completed', mode: preview.plan.mode });
    return route;
  }

  /**
   * Combine (AC28–AC33): one transaction that re-plans and writes the merge — inserts, LWW winners with the winner's
   * timestamps, remapped / rebuilt / de-duplicated rows with `updatedAt = now`. Nothing is cleared.
   */
  private async writeMerge(envelope: ExportEnvelopeV1): Promise<void> {
    const { uow, repos, exporter, clock } = this.deps;
    await uow.run(USER_TABLE_NAMES, async () => {
      // Re-plan against the rows as they are now, inside the write transaction (final v1 review SF-1): local changes
      // made after the preview (another tab, a reconcile job, an autosave) are compared, never overwritten blindly.
      const local = (await exporter.buildEnvelope()).tables;
      const plan = planMerge(envelope, local, clock.now().toISOString());
      for (const name of IMPORT_WRITE_ORDER) await this.writeTable(repos, name, plan.writes);
    });
  }

  /**
   * Replace (AC24): in one transaction, clear every user table, `changes` and `drafts`, then write the file's rows with
   * their own timestamps; the base repository appends one `put` change row per row. `meta` and `secrets` are untouched.
   */
  private async writeReplace(tables: ExportEnvelopeV1['tables']): Promise<void> {
    const { uow, repos } = this.deps;
    const scope = [...USER_TABLE_NAMES, 'changes', 'drafts'] as const;
    await uow.run(scope, async () => {
      await uow.clearAll(scope);
      for (const name of IMPORT_WRITE_ORDER) await this.writeTable(repos, name, tables);
    });
  }

  private async writeTable<K extends UserTableName>(
    repos: ImportRepositories,
    name: K,
    tables: ExportEnvelopeV1['tables'],
  ): Promise<void> {
    const rows = tables[name];
    if (rows.length > 0) await repos[name].bulkUpsert([...rows], { preserveTimestamps: true });
  }
}
