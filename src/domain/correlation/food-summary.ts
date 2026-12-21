// Food & symptom summary (spec 012 AC1, AC6, AC7): for every food at once, exposures N and exposures followed by a
// linked symptom M — the same rules as `foodEvidence` (spec 004 §B10): explicit links only, "Not food-related" never
// counts, `percentEaten = 0` is not an exposure, deleted rows ignored. One pass over meals and reactions. Pure.
import { exposedFoodIds, indexLinkedReactions, isFollowedBy, type EvidenceReaction } from './exposures';
import type { Meal } from '../schemas/meal';

export interface FoodSummary {
  /** Exposures: live meals with ≥ 1 item of the food eaten, one per meal. */
  n: number;
  /** Exposures with ≥ 1 explicitly linked, live, food-related reaction. */
  m: number;
}

/** Summary per food id; foods never eaten are absent (treat as `{ n: 0, m: 0 }`). */
export function summarizeFoods(
  meals: readonly Pick<Meal, 'id' | 'items' | 'deletedAt'>[],
  reactions: readonly EvidenceReaction[],
): Map<string, FoodSummary> {
  const reactionsByMealId = indexLinkedReactions(reactions);
  const summary = new Map<string, FoodSummary>();
  for (const meal of meals) {
    const foodIds = exposedFoodIds(meal);
    if (foodIds.size === 0) continue;
    const followed = isFollowedBy(meal, reactionsByMealId);
    for (const foodId of foodIds) {
      const row = summary.get(foodId) ?? { n: 0, m: 0 };
      row.n += 1;
      if (followed) row.m += 1;
      summary.set(foodId, row);
    }
  }
  return summary;
}
