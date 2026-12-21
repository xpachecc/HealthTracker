// Food exposures and evidence (spec 004 §B10, AC35; ADR-0009 rev 3, grill D18). Pure. Only explicit meal links count:
// a reaction counts for a meal only when the user put that meal in `mealIds`; "Not food-related" reactions never count
// and nothing is attributed by timing. Observations only — no percentages or baselines in v1 (spec 010).
import { stageAt, type StagePeriod } from '../diet/stage-at';
import { STAGE_CODES, type StageCode } from '../reference/diet-stages';
import type { Meal } from '../schemas/meal';

/** The reaction fields evidence reads (spec 005 `Reaction` rows satisfy it). */
export interface EvidenceReaction {
  id: string;
  mealIds: readonly string[];
  notFoodRelated: boolean;
  deletedAt?: string;
}

export type EvidenceMeal = Pick<Meal, 'id' | 'eatenAt' | 'items' | 'deletedAt'>;

export interface FoodEvidence {
  /** Exposures: live meals with ≥ 1 item of the food eaten (`percentEaten` absent or > 0), one per meal. */
  n: number;
  lastEatenAt?: string;
  /** Exposures with ≥ 1 linked reaction, newest first. */
  linked: { mealId: string; reactionIds: string[] }[];
  /** Per stage open at each exposure's `eatenAt` (`none` = no stage set then), in stage order, `none` last. */
  byStage: { stageCode: StageCode | 'none'; n: number; linked: number }[];
}

/** Live reactions that count as food evidence, indexed by linked meal id. */
export function indexLinkedReactions(reactions: readonly EvidenceReaction[]): Map<string, EvidenceReaction[]> {
  const byMeal = new Map<string, EvidenceReaction[]>();
  for (const reaction of reactions) {
    if (reaction.deletedAt !== undefined || reaction.notFoodRelated) continue;
    for (const mealId of reaction.mealIds) {
      const list = byMeal.get(mealId);
      if (list === undefined) byMeal.set(mealId, [reaction]);
      else list.push(reaction);
    }
  }
  return byMeal;
}

function countingReactions(
  meal: Pick<Meal, 'id' | 'deletedAt'>,
  reactionsByMealId: ReadonlyMap<string, readonly EvidenceReaction[]>,
): EvidenceReaction[] {
  if (meal.deletedAt !== undefined) return [];
  return (reactionsByMealId.get(meal.id) ?? []).filter((r) => r.deletedAt === undefined && !r.notFoodRelated);
}

/** True when a live, food-related reaction explicitly links the (live) meal. */
export function isFollowedBy(
  meal: Pick<Meal, 'id' | 'deletedAt'>,
  reactionsByMealId: ReadonlyMap<string, readonly EvidenceReaction[]>,
): boolean {
  return countingReactions(meal, reactionsByMealId).length > 0;
}

function isExposure(meal: EvidenceMeal, foodId: string): boolean {
  return (
    meal.deletedAt === undefined &&
    meal.items.some((item) => item.foodId === foodId && (item.percentEaten === undefined || item.percentEaten > 0))
  );
}

/** Food ids the live meal is an exposure for (items eaten: `percentEaten` absent or > 0), once each; none if deleted. */
export function exposedFoodIds(meal: Pick<Meal, 'items' | 'deletedAt'>): Set<string> {
  if (meal.deletedAt !== undefined) return new Set();
  return new Set(
    meal.items.filter((item) => item.percentEaten === undefined || item.percentEaten > 0).map((item) => item.foodId),
  );
}

/** Exposure count per food id over all meals (`FoodEvidence.n` for every food at once; spec 007 `times_eaten`). */
export function exposureCounts(meals: readonly Pick<Meal, 'items' | 'deletedAt'>[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const meal of meals) {
    for (const foodId of exposedFoodIds(meal)) counts.set(foodId, (counts.get(foodId) ?? 0) + 1);
  }
  return counts;
}

export function foodEvidence(
  foodId: string,
  meals: readonly EvidenceMeal[],
  reactions: readonly EvidenceReaction[],
  stageEntries: readonly StagePeriod[],
): FoodEvidence {
  const reactionsByMealId = indexLinkedReactions(reactions);
  const liveStages = stageEntries.filter((entry) => entry.deletedAt === undefined);
  const exposures = meals
    .filter((meal) => isExposure(meal, foodId))
    .sort((a, b) => Date.parse(b.eatenAt) - Date.parse(a.eatenAt));
  const stageCounts = new Map<StageCode | 'none', { n: number; linked: number }>();
  const linked: FoodEvidence['linked'] = [];
  for (const meal of exposures) {
    const reactionIds = countingReactions(meal, reactionsByMealId).map((r) => r.id);
    if (reactionIds.length > 0) linked.push({ mealId: meal.id, reactionIds });
    const stageCode = stageAt(liveStages, meal.eatenAt)?.stageCode ?? 'none';
    const counts = stageCounts.get(stageCode) ?? { n: 0, linked: 0 };
    counts.n += 1;
    if (reactionIds.length > 0) counts.linked += 1;
    stageCounts.set(stageCode, counts);
  }
  const byStage = [...STAGE_CODES, 'none' as const].flatMap((stageCode) => {
    const counts = stageCounts.get(stageCode);
    return counts === undefined ? [] : [{ stageCode, ...counts }];
  });
  const evidence: FoodEvidence = { n: exposures.length, linked, byStage };
  const latest = exposures[0];
  if (latest !== undefined) evidence.lastEatenAt = latest.eatenAt;
  return evidence;
}
