// Alert (DATA_MODEL §3.12, ADR-0005, spec 004 §B9). Strict. Stage and constraint notes (spec 004), red flags
// (specs 005/006) and AI refinements (spec 011) share this shape. An Alert is an owned dependent of its related entry
// and follows its soft delete/restore (ADR-0003 rev).
import { z } from 'zod';
import { BaseEntitySchema, Instant, MessageText, Uuid } from './common';
import { StageCodeSchema } from './diet-stage-entry';

export const ALERT_KINDS = ['stage_note', 'red_flag'] as const;
export const AlertKind = z.enum(ALERT_KINDS);
export type AlertKind = z.infer<typeof AlertKind>;

export const ALERT_SOURCES = ['rules', 'ai', 'static'] as const;
export const AlertSource = z.enum(ALERT_SOURCES);
export type AlertSource = z.infer<typeof AlertSource>;

export const ALERT_STATUSES = ['unread', 'read', 'dismissed'] as const;
export const AlertStatus = z.enum(ALERT_STATUSES);
export type AlertStatus = z.infer<typeof AlertStatus>;

export const ALERT_RELATED_TYPES = ['meal_item', 'meal', 'reaction', 'daily_health', 'day', 'exercise_session'] as const;
export const AlertRelatedType = z.enum(ALERT_RELATED_TYPES);
export type AlertRelatedType = z.infer<typeof AlertRelatedType>;

export const REFINEMENT_STATUSES = ['pending', 'done', 'failed', 'skipped', 'not_applicable'] as const;
export const RefinementStatus = z.enum(REFINEMENT_STATUSES);
export type RefinementStatus = z.infer<typeof RefinementStatus>;

export const ALERT_LIMITS = { aiModel: 80, refinementAttemptsMax: 3 } as const;

/** Validation issue messages are stable codes (ADR-0013). */
export const ALERT_ISSUES = {
  staticSourceMismatch: 'alert.source.staticIffRedFlag',
} as const;

/** Object shape without the cross-field rule (use for `.pick()`); storage uses `AlertSchema`. */
export const AlertObjectSchema = BaseEntitySchema.extend({
  kind: AlertKind,
  source: AlertSource,
  status: AlertStatus,
  readAt: Instant.optional(),
  /** Rendered snapshot (≤ 600 chars); stored without the inline "You can still save" suffix. */
  message: MessageText,
  /** Absent for AI text. */
  messageKey: z.string().min(1).optional(),
  messageParams: z.record(z.string(), z.string()).optional(),
  relatedType: AlertRelatedType,
  /** Entity id, or a LocalDate for `day`. */
  relatedId: z.string().min(1),
  /** Meal id for `meal_item`. */
  relatedParentId: Uuid.optional(),
  /** Stage snapshot at check time; never re-evaluated. */
  stageCode: StageCodeSchema.optional(),
  ruleId: z.string().min(1).optional(),
  /** `stage:<itemId>:<ruleId>`, `constraint:<itemId>`, `ai:<ruleAlertId>`, `redflag.<rule>:<localDate>`. */
  dedupKey: z.string().min(1),
  supersedesId: Uuid.optional(),
  aiModel: z.string().trim().min(1).max(ALERT_LIMITS.aiModel).optional(),
  refinementStatus: RefinementStatus.optional(),
  refinementAttempts: z.number().int().min(0).max(ALERT_LIMITS.refinementAttemptsMax).optional(),
}).strict();

/** DATA_MODEL invariant 6: `source = 'static'` ⇔ `kind = 'red_flag'`. */
export const AlertSchema = AlertObjectSchema.superRefine((alert, ctx) => {
  if ((alert.source === 'static') !== (alert.kind === 'red_flag')) {
    ctx.addIssue({ code: 'custom', path: ['source'], message: ALERT_ISSUES.staticSourceMismatch });
  }
});

export type Alert = z.infer<typeof AlertSchema>;
export type AlertInput = z.input<typeof AlertSchema>;
