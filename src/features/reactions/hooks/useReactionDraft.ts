// Reaction form draft (spec 005 G-AC6, plan 005-D1): `form:reaction-new` for a new entry, `form:reaction-edit:<id>` for
// an edit. Holds the whole form state so Continue — and the "+ Log that meal" detour (AC4) — restore every field.
import type { DurationBucketCode } from '../../../domain/reactions/onset';
import type { PainLocation, SymptomGroup } from '../../../domain/reference/symptoms';
import { useDraft, type UseDraftResult } from '../../_shared';

export const NEW_REACTION_DRAFT_ID = 'form:reaction-new';
export const editReactionDraftId = (reactionId: string) => `form:reaction-edit:${reactionId}`;

/** A chosen symptom: an existing code, or a new custom symptom created on save (AC14). */
export interface ReactionFormSymptom {
  /** Built-in code or `custom:<id>`; absent for a new custom symptom. */
  code?: string;
  newCustom?: { name: string; group: SymptomGroup };
  /** Own severity when "Set severity for each" is on (AC13). */
  severity?: number;
}

export interface ReactionFormState {
  observedAt: string;
  /** Selected meals, in selection order (AC5); empty when Not food-related or nothing chosen yet. */
  mealIds: string[];
  notFoodRelated: boolean;
  symptoms: ReactionFormSymptom[];
  /** The one shared severity (unset until chosen, AC17). */
  severity?: number;
  perSymptomSeverity: boolean;
  painLocation?: PainLocation;
  /** "How many times?" for Vomiting (AC21), default 1. */
  vomitCount: number;
  /** Typed onset minutes; absent = computed from the most recent selected meal (AC18). */
  onsetMinutes?: number;
  /** "How long?" chip, or typed custom minutes (AC19); absent = nothing chosen. */
  duration?: { bucket: DurationBucketCode } | { customMinutes: number };
  notes?: string;
}

export function useReactionDraft(reactionId?: string): UseDraftResult<ReactionFormState> {
  return useDraft<ReactionFormState>(
    reactionId === undefined ? NEW_REACTION_DRAFT_ID : editReactionDraftId(reactionId),
  );
}
