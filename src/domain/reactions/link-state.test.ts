import { describe, expect, it } from 'vitest';
import { buildNotFoodRelatedReaction, buildReaction } from '../../test/factories/reaction';
import { LINK_STATES, linkState } from './link-state';

describe('linkState (spec 005 B1, D18) — T6 unit part', () => {
  it('has exactly two states and no "not sure" state', () => {
    expect([...LINK_STATES]).toEqual(['linked', 'not_food_related']);
  });

  it('linked for one or several meals', () => {
    expect(linkState(buildReaction())).toBe('linked');
    expect(
      linkState(
        buildReaction({
          mealIds: ['c4b3a291-8f7e-4d6c-9b5a-4e3d2c1b0a99', '10000000-0000-4000-8000-000000000001'],
        }),
      ),
    ).toBe('linked');
  });

  it('not food-related for the explicit classification', () => {
    expect(linkState(buildNotFoodRelatedReaction())).toBe('not_food_related');
  });
});
