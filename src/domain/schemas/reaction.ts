// Reaction (DATA_MODEL §3.7, spec 005 §Data DM-005-1/2/4/6/8, B5). Strict. One row per symptom; symptoms saved together
// share `entryGroupId`. Link states (D18, ADR-0009 rev 3): linked (`mealIds` 1–10, `notFoodRelated = false`) or not
// food-related (`mealIds = []`, `notFoodRelated = true`) — no "not sure" state. `localDate` is derived by domain code.
// The static `ReactionSchema` validates stored/imported rows; services also apply `reactionSchemaAt(now)` for
// `observedAt ≤ now + 5 min` (clock from the injected `Clock`). A custom symptom's group is checked by the service.
import { z } from 'zod';
import {
  BuiltInSymptomCode,
  CUSTOM_SYMPTOM_PREFIX,
  PainLocation,
  SymptomGroup,
  VOMITING_CODE,
  builtInGroupOf,
  isBuiltInSymptomCode,
} from '../reference/symptoms';
import { BaseEntitySchema, Instant, LocalDate, NotesText, Score10, Uuid } from './common';

export const REACTION_LIMITS = {
  maxMealIds: 10,
  vomitCountMin: 1,
  vomitCountMax: 50,
  /** Onset and duration: 0–10,080 minutes (7 days). */
  minutesMax: 10_080,
  /** Allowed clock skew for `observedAt` in the future (backdating is unlimited). */
  futureToleranceMs: 5 * 60_000,
} as const;

/** Validation issue messages are stable codes (ADR-0013); user-facing copy lives in `features/reactions/strings.ts`. */
export const REACTION_ISSUES = {
  linkRequired: 'reaction.link.required',
  notFoodRelatedWithMeals: 'reaction.link.notFoodRelatedWithMeals',
  mealIdsDuplicate: 'reaction.mealIds.duplicate',
  symptomGroupMismatch: 'reaction.symptomGroup.mismatch',
  painLocationNotAllowed: 'reaction.painLocation.notAllowed',
  vomitCountNotAllowed: 'reaction.vomitCount.notAllowed',
  observedAtInFuture: 'reaction.observedAt.inFuture',
} as const;

const CUSTOM_CODE_PATTERN = new RegExp(
  `^${CUSTOM_SYMPTOM_PREFIX}[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`,
);

/** A built-in symptom code or `custom:<CustomSymptom.id>` (lower-case UUID). */
export const SymptomCode = z.union([BuiltInSymptomCode, z.string().regex(CUSTOM_CODE_PATTERN)]);
export type SymptomCode = z.infer<typeof SymptomCode>;

export function isCustomSymptomCode(code: string): boolean {
  return CUSTOM_CODE_PATTERN.test(code);
}

const Minutes = z.number().int().min(0).max(REACTION_LIMITS.minutesMax);

/** Object shape without cross-field rules (use for `.pick()` in forms); storage uses `ReactionSchema`. */
export const ReactionObjectSchema = BaseEntitySchema.extend({
  observedAt: Instant,
  /** Derived from `observedAt` + `tz` (ADR-0008). */
  localDate: LocalDate,
  /** User-picked meals (multiEntry index `*mealIds`); empty only when `notFoodRelated`. */
  mealIds: z.array(Uuid).max(REACTION_LIMITS.maxMealIds),
  /** Explicit "Not food-related" classification (DM-005-8, replaces `linkUnsure`). */
  notFoodRelated: z.boolean(),
  symptomCode: SymptomCode,
  /** Snapshot of the symptom's group (built-in: the code's group; custom: the CustomSymptom's group). */
  symptomGroup: SymptomGroup,
  severity: Score10,
  /** Only for built-in `pain_site.*` codes, incl. bleeding location (ruling on Q-005-4). */
  painLocation: PainLocation.optional(),
  /** Only for `upper_gi.vomiting` (DM-005-2). */
  vomitCount: z.number().int().min(REACTION_LIMITS.vomitCountMin).max(REACTION_LIMITS.vomitCountMax).optional(),
  /** Shared by every member when ≥ 2 symptoms are saved together (DM-005-1); not indexed. */
  entryGroupId: Uuid.optional(),
  /** Display data only, from the most recent linked meal (AC18). */
  onsetMinutes: Minutes.optional(),
  durationMinutes: Minutes.optional(),
  notes: NotesText.optional(),
}).strict();

type ReactionShape = z.infer<typeof ReactionObjectSchema>;

function refineReaction(reaction: ReactionShape, ctx: z.RefinementCtx): void {
  if (reaction.notFoodRelated && reaction.mealIds.length > 0) {
    ctx.addIssue({ code: 'custom', path: ['mealIds'], message: REACTION_ISSUES.notFoodRelatedWithMeals });
  }
  if (!reaction.notFoodRelated && reaction.mealIds.length === 0) {
    ctx.addIssue({ code: 'custom', path: ['mealIds'], message: REACTION_ISSUES.linkRequired });
  }
  if (new Set(reaction.mealIds).size !== reaction.mealIds.length) {
    ctx.addIssue({ code: 'custom', path: ['mealIds'], message: REACTION_ISSUES.mealIdsDuplicate });
  }
  const code = reaction.symptomCode;
  if (isBuiltInSymptomCode(code) && builtInGroupOf(code) !== reaction.symptomGroup) {
    ctx.addIssue({ code: 'custom', path: ['symptomGroup'], message: REACTION_ISSUES.symptomGroupMismatch });
  }
  if (reaction.painLocation !== undefined && !code.startsWith('pain_site.')) {
    ctx.addIssue({ code: 'custom', path: ['painLocation'], message: REACTION_ISSUES.painLocationNotAllowed });
  }
  if (reaction.vomitCount !== undefined && code !== VOMITING_CODE) {
    ctx.addIssue({ code: 'custom', path: ['vomitCount'], message: REACTION_ISSUES.vomitCountNotAllowed });
  }
}

export const ReactionSchema = ReactionObjectSchema.superRefine(refineReaction);

export type Reaction = z.infer<typeof ReactionSchema>;
export type ReactionInput = z.input<typeof ReactionSchema>;

/** `ReactionSchema` plus `observedAt ≤ now + 5 min` (spec 005 B5); `now` comes from the injected Clock. */
export function reactionSchemaAt(now: Date) {
  const latest = now.getTime() + REACTION_LIMITS.futureToleranceMs;
  return ReactionObjectSchema.superRefine((reaction, ctx) => {
    refineReaction(reaction, ctx);
    if (Date.parse(reaction.observedAt) > latest) {
      ctx.addIssue({ code: 'custom', path: ['observedAt'], message: REACTION_ISSUES.observedAtInFuture });
    }
  });
}
