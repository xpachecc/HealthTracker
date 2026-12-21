// Pure helpers for the reaction form state (spec 005 AC1, AC5–AC7, AC12, AC13, AC18, AC19, AC21). No React.
import type { ReactionDraft, ReactionDraftSymptom } from '../../../application/reactions/reaction-service';
import { durationBucketOf, durationMinutesFor, onsetFromMeals } from '../../../domain/reactions/onset';
import { isVomiting, revealsLocation } from '../../../domain/reference/symptoms';
import type { Reaction } from '../../../domain/schemas/reaction';
import type { ReactionFormState, ReactionFormSymptom } from '../hooks/useReactionDraft';

export function emptyReactionForm(now: Date): ReactionFormState {
  return {
    observedAt: now.toISOString(),
    mealIds: [],
    notFoodRelated: false,
    symptoms: [],
    perSymptomSeverity: false,
    vomitCount: 1,
  };
}

/** Stable key of a chosen symptom (code, or `new:<name>` for a pending custom symptom). */
export function symptomKey(symptom: ReactionFormSymptom): string {
  return symptom.code ?? `new:${symptom.newCustom?.name.trim().toLowerCase() ?? ''}`;
}

/** Severity of a symptom as it will be saved (its own with "Set severity for each", else the shared one). */
export function severityOf(state: ReactionFormState, symptom: ReactionFormSymptom): number | undefined {
  return state.perSymptomSeverity ? symptom.severity : state.severity;
}

export type SaveBlock = 'symptom' | 'link';

/**
 * Why Save is disabled (AC1, AC7, AC13): no symptom or a missing severity → `symptom`; then no meal and not
 * "Not food-related" → `link`. Undefined when the entry can be saved.
 */
export function saveBlock(state: ReactionFormState): SaveBlock | undefined {
  if (state.symptoms.length === 0) return 'symptom';
  if (state.symptoms.some((symptom) => severityOf(state, symptom) === undefined)) return 'symptom';
  if (!state.notFoodRelated && state.mealIds.length === 0) return 'link';
  return undefined;
}

/** Toggles a meal; choosing a meal clears "Not food-related" (AC6). */
export function toggleMeal(state: ReactionFormState, mealId: string): ReactionFormState {
  const selected = state.mealIds.includes(mealId);
  return {
    ...state,
    notFoodRelated: false,
    mealIds: selected ? state.mealIds.filter((id) => id !== mealId) : [...state.mealIds, mealId],
  };
}

/** Adds meals (e.g. from "Earlier meal…"); clears "Not food-related". */
export function addMeals(state: ReactionFormState, mealIds: readonly string[]): ReactionFormState {
  const next = [...state.mealIds];
  for (const id of mealIds) if (!next.includes(id)) next.push(id);
  return { ...state, notFoodRelated: false, mealIds: next };
}

/** "Not food-related" clears every meal selection (AC6); tapping it again turns it off. */
export function toggleNotFoodRelated(state: ReactionFormState): ReactionFormState {
  return state.notFoodRelated
    ? { ...state, notFoodRelated: false }
    : { ...state, notFoodRelated: true, mealIds: [], onsetMinutes: undefined };
}

/** True once the user entered anything worth keeping as a draft. */
export function hasContent(state: ReactionFormState): boolean {
  return (
    state.symptoms.length > 0 ||
    state.mealIds.length > 0 ||
    state.notFoodRelated ||
    state.severity !== undefined ||
    (state.notes ?? '').trim() !== ''
  );
}

/** Onset shown/stored (AC18): typed minutes, else computed from the most recent selected meal; none if not food-related. */
export function onsetOf(state: ReactionFormState, selectedMeals: readonly { eatenAt: string }[]): number | undefined {
  if (state.notFoodRelated) return undefined;
  return state.onsetMinutes ?? onsetFromMeals(state.observedAt, selectedMeals);
}

/** The service draft for a savable state (`saveBlock(state) === undefined`). */
export function toReactionDraft(
  state: ReactionFormState,
  selectedMeals: readonly { eatenAt: string }[],
): ReactionDraft {
  const notes = state.notes?.trim();
  const duration =
    state.duration === undefined
      ? undefined
      : 'bucket' in state.duration
        ? durationMinutesFor(state.duration.bucket)
        : state.duration.customMinutes;
  return {
    observedAt: state.observedAt,
    mealIds: state.notFoodRelated ? [] : [...state.mealIds],
    notFoodRelated: state.notFoodRelated,
    symptoms: state.symptoms.flatMap((symptom): ReactionDraftSymptom[] => {
      const severity = severityOf(state, symptom) ?? 0;
      const { code, newCustom } = symptom;
      if (newCustom !== undefined) return [{ newCustom, severity }];
      if (code === undefined) return [];
      return [
        {
          code,
          severity,
          ...(revealsLocation(code) && state.painLocation !== undefined ? { painLocation: state.painLocation } : {}),
          ...(isVomiting(code) ? { vomitCount: state.vomitCount } : {}),
        },
      ];
    }),
    ...(onsetOf(state, selectedMeals) !== undefined ? { onsetMinutes: onsetOf(state, selectedMeals) } : {}),
    ...(duration !== undefined ? { durationMinutes: duration } : {}),
    ...(notes !== undefined && notes !== '' ? { notes } : {}),
  };
}

/** The form state of a saved entry (AC34): shared fields from the first member, symptoms in the given order. */
export function formFromEntry(members: readonly Reaction[]): ReactionFormState | undefined {
  const first = members[0];
  if (first === undefined) return undefined;
  const severities = new Set(members.map((member) => member.severity));
  const perSymptomSeverity = severities.size > 1;
  const location = members.find((member) => member.painLocation !== undefined)?.painLocation;
  const vomitCount = members.find((member) => member.vomitCount !== undefined)?.vomitCount ?? 1;
  const bucket = durationBucketOf(first.durationMinutes);
  const duration =
    first.durationMinutes === undefined
      ? undefined
      : bucket !== undefined
        ? { bucket: bucket.code }
        : { customMinutes: first.durationMinutes };
  return {
    observedAt: first.observedAt,
    mealIds: [...first.mealIds],
    notFoodRelated: first.notFoodRelated,
    symptoms: members.map((member) => ({
      code: member.symptomCode,
      ...(perSymptomSeverity ? { severity: member.severity } : {}),
    })),
    ...(perSymptomSeverity ? {} : { severity: first.severity }),
    perSymptomSeverity,
    ...(location !== undefined ? { painLocation: location } : {}),
    vomitCount,
    ...(first.onsetMinutes !== undefined ? { onsetMinutes: first.onsetMinutes } : {}),
    ...(duration !== undefined ? { duration } : {}),
    ...(first.notes !== undefined ? { notes: first.notes } : {}),
  };
}
