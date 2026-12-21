// Spec 004 §B9 alert diff (AC25), pure part of T22.
import { describe, expect, it } from 'vitest';
import { buildAlert } from '../../test/factories/alert';
import { diffAlerts } from './alert-diff';
import type { NoteSpec } from './build-notes';

const ITEM = '5d2c8b1a-7e3f-4a9b-b6c5-1d2e3f4a5b6c';
const params = { stageName: 'Full liquid', foodName: 'Apple, raw with skin', earliestStageName: 'Regular' };
const note = (overrides: Partial<NoteSpec> = {}): NoteSpec => ({
  itemId: ITEM,
  ruleId: 'stage.earliest_after_current',
  messageKey: 'stage.not_typical',
  messageParams: params,
  message: 'm',
  stageCode: 'full_liquid',
  dedupKey: `stage:${ITEM}:stage.earliest_after_current`,
  ...overrides,
});

describe('diffAlerts', () => {
  it('same dedupKey and params → keep untouched', () => {
    const alert = buildAlert({ status: 'read', readAt: '2026-10-24T18:00:00.000Z' });
    expect(diffAlerts([alert], [note()])).toEqual({ keep: [alert], remove: [], create: [] });
  });

  it('outcome gone or item removed → remove', () => {
    const alert = buildAlert();
    expect(diffAlerts([alert], [])).toEqual({ keep: [], remove: [alert], create: [] });
  });

  it('changed params → remove old and create new', () => {
    const alert = buildAlert();
    const changed = note({ messageParams: { ...params, stageName: 'Pureed' }, stageCode: 'pureed' });
    expect(diffAlerts([alert], [changed])).toEqual({ keep: [], remove: [alert], create: [changed] });
  });

  it('new outcome → create; param key order does not matter', () => {
    const alert = buildAlert({
      messageParams: { earliestStageName: 'Regular', foodName: 'Apple, raw with skin', stageName: 'Full liquid' },
    });
    const constraint = note({
      ruleId: 'constraint.match',
      messageKey: 'constraint.match',
      messageParams: { constraints: 'x', allergies: 'x' },
      dedupKey: `constraint:${ITEM}`,
    });
    expect(diffAlerts([alert], [note(), constraint])).toEqual({ keep: [alert], remove: [], create: [constraint] });
  });

  it('ignores deleted alerts and non-rule alerts', () => {
    const deleted = buildAlert({ deletedAt: '2026-10-24T18:00:00.000Z' });
    const ai = buildAlert({ id: 'e7f6d5c4-b3a2-4918-8f7e-6d5c4b3a2919', source: 'ai', aiModel: 'm', dedupKey: 'ai:x' });
    expect(diffAlerts([deleted, ai], [note()])).toEqual({ keep: [], remove: [], create: [note()] });
  });
});
