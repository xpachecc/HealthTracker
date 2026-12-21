// Food evidence for the detail screen (spec 004 §B10, AC35): exposures from live meals with the food, explicit
// reaction links only, by stage via `stageAt`. Pure computation in `domain/correlation/exposures.ts`.
import { useLiveQuery } from 'dexie-react-hooks';
import { useServices } from '../../../app/providers';
import { foodEvidence, type FoodEvidence } from '../../../domain/correlation/exposures';
import { useStageHistory } from '../../diet-stages';
import { storedSymptomLabel } from '../../reactions';

/** Display data of a linked reaction (symptom label, severity, when). */
export interface LinkedReactionView {
  id: string;
  symptom: string;
  severity: number;
  observedAt: string;
}

export interface FoodEvidenceView {
  evidence: FoodEvidence;
  reactions: ReadonlyMap<string, LinkedReactionView>;
}

export function useFoodEvidence(foodId: string): FoodEvidenceView | undefined {
  const { repos } = useServices();
  const history = useStageHistory();
  const data = useLiveQuery(async () => {
    const meals = await repos.meals.listByFood(foodId);
    const mealIds = new Set(meals.map((meal) => meal.id));
    // Only reactions that link one of these meals can count (explicit links, D18); `foodEvidence` applies the rest.
    const [reactions, customs] = await Promise.all([
      repos.reactions.all(),
      repos.customSymptoms.all({ includeDeleted: true }),
    ]);
    const links = reactions.filter((reaction) => reaction.mealIds.some((id) => mealIds.has(id)));
    const views: LinkedReactionView[] = links.map((reaction) => ({
      id: reaction.id,
      symptom: storedSymptomLabel(reaction.symptomCode, customs),
      severity: reaction.severity,
      observedAt: reaction.observedAt,
    }));
    return { meals, links, views };
  }, [repos.meals, repos.reactions, repos.customSymptoms, foodId]);
  if (data === undefined || history === undefined) return undefined;
  return {
    evidence: foodEvidence(foodId, data.meals, data.links, history),
    reactions: new Map(data.views.map((view) => [view.id, view])),
  };
}
