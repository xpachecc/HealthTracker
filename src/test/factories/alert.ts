import { AlertSchema, type Alert, type AlertInput } from '../../domain/schemas/alert';

const ITEM_ID = '5d2c8b1a-7e3f-4a9b-b6c5-1d2e3f4a5b6c';
const MEAL_ID = 'c4b3a291-8f7e-4d6c-9b5a-4e3d2c1b0a99';

/** A valid synthetic rule stage note for the factory meal item (spec 004 AC17 shape), parsed through the real schema. */
export function buildAlert(overrides: Partial<AlertInput> = {}): Alert {
  return AlertSchema.parse({
    id: 'e7f6d5c4-b3a2-4918-8f7e-6d5c4b3a2918',
    createdAt: '2026-10-24T17:40:00.000Z',
    updatedAt: '2026-10-24T17:40:00.000Z',
    tz: 'America/Chicago',
    schemaVersion: 1,
    kind: 'stage_note',
    source: 'rules',
    status: 'unread',
    message: 'Not typical for the Full liquid stage. Apple, raw with skin is usually introduced at Regular.',
    messageKey: 'stage.not_typical',
    messageParams: { stageName: 'Full liquid', foodName: 'Apple, raw with skin', earliestStageName: 'Regular' },
    relatedType: 'meal_item',
    relatedId: ITEM_ID,
    relatedParentId: MEAL_ID,
    stageCode: 'full_liquid',
    ruleId: 'stage.earliest_after_current',
    dedupKey: `stage:${ITEM_ID}:stage.earliest_after_current`,
    refinementStatus: 'not_applicable',
    ...overrides,
  });
}
