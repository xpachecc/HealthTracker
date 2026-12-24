// The symptom entries of one day with what their rows need (Today's timeline and the Journal).
import type { JournalContext } from '../../../application/modules/types';
import type { CustomSymptom } from '../../../domain/schemas/custom-symptom';
import type { Meal } from '../../../domain/schemas/meal';
import type { Reaction } from '../../../domain/schemas/reaction';
import { groupEntries } from './reaction-entry';

export interface ReactionDay {
  members: Reaction[];
  liveMeals: ReadonlyMap<string, Meal>;
  customs: readonly CustomSymptom[];
}

export async function loadReactionDay(repos: JournalContext['repos'], date: string): Promise<ReactionDay[]> {
  const reactions = await repos.reactions.listByLocalDate(date);
  const meals = await repos.meals.getMany([...new Set(reactions.flatMap((reaction) => reaction.mealIds))]);
  const liveMeals = new Map(meals.map((meal) => [meal.id, meal]));
  const customs = await repos.customSymptoms.all({ includeDeleted: true });
  return groupEntries(reactions).map((members) => ({ members, liveMeals, customs }));
}
