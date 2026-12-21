// Restore preview model (spec 007 AC20, AC32, AC34; UX §6.12): what the preview sheet shows before anything is written.
// Pure: built from the validated file, the plan and a few facts about the device.
import type { ImportPlan } from '../../domain/merge/plan';
import type { ImportMode, ImportProblem } from '../../domain/merge/validate';
import type { ExportEnvelopeV1 } from '../../domain/schemas/export-envelope';

/** Live rows in the file, per preview line (AC20). */
export interface PreviewCounts {
  meals: number;
  symptoms: number;
  checkIns: number;
  stageEntries: number;
  foods: number;
  notesAndPrompts: number;
  exercise: number;
  goals: number;
}

export interface PreviewModel {
  fileName: string;
  /** `exportedAt` of the file (Instant) and its zone, for "Exported <date> · format v<N>". */
  exportedAt: string;
  exportedTz: string;
  formatVersion: number;
  mode: ImportMode;
  counts: PreviewCounts;
  /** First and last `localDate` of the file's live meals, symptoms and check-ins; absent when there are none. */
  dateRange?: { from: string; to: string };
  warnings: ImportProblem[];
  warningCount: number;
  /** "Stage history will be combined; N entries adjusted." (Combine only). */
  stageAdjustments: number;
  /** The device holds data the user entered (the "Save a backup of current data first" checkbox and mode are shown). */
  hasUserRows: boolean;
  /** "Unsaved drafts will be discarded." (Replace). */
  hasDrafts: boolean;
  /** Combine would add nothing: "Nothing new to add." and Restore disabled. */
  isNoop: boolean;
  /** The file has a live profile (routing after a restore, spec 002 AC2). */
  fileHasProfile: boolean;
}

const live = <T extends { deletedAt?: string }>(rows: readonly T[]): T[] =>
  rows.filter((row) => row.deletedAt === undefined);

export interface PreviewInput {
  fileName: string;
  formatVersion: number;
  envelope: ExportEnvelopeV1;
  plan: ImportPlan;
  warnings: ImportProblem[];
  warningCount: number;
  hasUserRows: boolean;
  hasDrafts: boolean;
}

export function buildPreviewModel(input: PreviewInput): PreviewModel {
  const { tables } = input.envelope;
  const dates = [
    ...live(tables.meals).map((row) => row.localDate),
    ...live(tables.reactions).map((row) => row.localDate),
    ...live(tables.dailyHealth).map((row) => row.localDate),
  ].sort();
  const model: PreviewModel = {
    fileName: input.fileName,
    exportedAt: input.envelope.exportedAt,
    exportedTz: input.envelope.exportedTz,
    formatVersion: input.formatVersion,
    mode: input.plan.mode,
    counts: {
      meals: live(tables.meals).length,
      symptoms: live(tables.reactions).length,
      checkIns: live(tables.dailyHealth).length,
      stageEntries: live(tables.dietStageEntries).length,
      foods: live(tables.foods).length,
      notesAndPrompts: live(tables.alerts).length,
      exercise: live(tables.exerciseSessions).length,
      goals: live(tables.goals).length,
    },
    warnings: input.warnings,
    warningCount: input.warningCount,
    stageAdjustments: input.plan.stageAdjustments,
    hasUserRows: input.hasUserRows,
    hasDrafts: input.hasDrafts,
    isNoop: input.plan.isNoop,
    fileHasProfile: live(tables.profile).length > 0,
  };
  const [from] = dates;
  const to = dates.at(-1);
  if (from !== undefined && to !== undefined) model.dateRange = { from, to };
  return model;
}

/**
 * Whether the device holds data the user entered: any row in a user table other than the `settings` singleton (created
 * on first open) and built-in seed foods (created by the app).
 */
export function hasUserRows(tables: ExportEnvelopeV1['tables']): boolean {
  return Object.entries(tables).some(([name, rows]) => {
    if (name === 'settings') return false;
    if (name === 'foods') return (rows as { seedKey?: string }[]).some((food) => food.seedKey === undefined);
    return rows.length > 0;
  });
}
