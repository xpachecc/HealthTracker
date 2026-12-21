// DietStageEntry — one period of the diet-stage history (DATA_MODEL §3.3, spec 003 §Data). Strict; `direction` is
// always derived (`domain/diet/direction.ts`); history-wide rules (one open entry, contiguity) live in
// `domain/diet/history-invariants.ts`, not in this per-row schema.
import { z } from 'zod';
import { STAGE_CODES } from '../reference/diet-stages';
import { BaseEntitySchema, Instant, NotesText } from './common';

export const StageCodeSchema = z.enum(STAGE_CODES);

export const DIET_STAGE_DIRECTIONS = ['start', 'advance', 'regress', 'change'] as const;
export const DietStageDirection = z.enum(DIET_STAGE_DIRECTIONS);
export type DietStageDirection = z.infer<typeof DietStageDirection>;

/** Validation issue messages are stable codes (ADR-0013). */
export const DIET_STAGE_ISSUES = {
  endedNotAfterStart: 'dietStage.endedAt.notAfterStart',
} as const;

/** Object shape without the cross-field rule (use for `.pick()` in forms); storage uses `DietStageEntrySchema`. */
export const DietStageEntryObjectSchema = BaseEntitySchema.extend({
  stageCode: StageCodeSchema,
  startedAt: Instant,
  /** Absent = the open (current) entry. Equals the successor's `startedAt`. */
  endedAt: Instant.optional(),
  direction: DietStageDirection,
  notes: NotesText.optional(),
}).strict();

export const DietStageEntrySchema = DietStageEntryObjectSchema.superRefine((entry, ctx) => {
  if (entry.endedAt !== undefined && Date.parse(entry.endedAt) <= Date.parse(entry.startedAt)) {
    ctx.addIssue({ code: 'custom', path: ['endedAt'], message: DIET_STAGE_ISSUES.endedNotAfterStart });
  }
});

export type DietStageEntry = z.infer<typeof DietStageEntrySchema>;
export type DietStageEntryInput = z.input<typeof DietStageEntrySchema>;
