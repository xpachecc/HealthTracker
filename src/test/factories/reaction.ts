import { ReactionSchema, type Reaction, type ReactionInput } from '../../domain/schemas/reaction';

/** The factory meal (`buildMeal`): lunch at 12:40 Chicago time on 2026-10-24. */
const MEAL_ID = 'c4b3a291-8f7e-4d6c-9b5a-4e3d2c1b0a99';

const BASE = {
  id: '3b2a1f0e-9d8c-4b7a-a695-847362514033',
  createdAt: '2026-10-24T18:55:00.000Z',
  updatedAt: '2026-10-24T18:55:00.000Z',
  tz: 'America/Chicago',
  schemaVersion: 1,
  observedAt: '2026-10-24T18:55:00.000Z',
  localDate: '2026-10-24',
  symptomCode: 'lower_gi.bloating',
  symptomGroup: 'lower_gi',
  severity: 4,
} satisfies Partial<ReactionInput>;

/**
 * A valid synthetic linked Reaction (Bloating 4/10 at 13:55 Chicago time, 75 min after the factory lunch), parsed
 * through the real schema.
 */
export function buildReaction(overrides: Partial<ReactionInput> = {}): Reaction {
  return ReactionSchema.parse({ ...BASE, mealIds: [MEAL_ID], notFoodRelated: false, onsetMinutes: 75, ...overrides });
}

/** A valid synthetic not-food-related Reaction (no meal links, no onset), parsed through the real schema. */
export function buildNotFoodRelatedReaction(overrides: Partial<ReactionInput> = {}): Reaction {
  return ReactionSchema.parse({ ...BASE, mealIds: [], notFoodRelated: true, ...overrides });
}
