// Reaction link states (spec 005 B1, grill D18, ADR-0009 rev 3). Pure. Single source for 004 evidence, 009
// reintroduction and 010 correlation: a reaction is either linked to the meals in `mealIds` or explicitly not
// food-related. There is no third ("not sure") state and nothing is attributed to a meal by timing.
import type { Reaction } from '../schemas/reaction';

export const LINK_STATES = ['linked', 'not_food_related'] as const;
export type LinkState = (typeof LINK_STATES)[number];

/** `not_food_related` when the user classified it so; otherwise `linked` (1–10 `mealIds`, schema-enforced). */
export function linkState(reaction: Pick<Reaction, 'mealIds' | 'notFoodRelated'>): LinkState {
  return reaction.notFoodRelated ? 'not_food_related' : 'linked';
}
