import { describe, expect, it } from 'vitest';
import { buildAlert } from '../../test/factories/alert';
import { ALERT_ISSUES, AlertSchema } from './alert';

function issues(input: Record<string, unknown>): string[] {
  const result = AlertSchema.safeParse({ ...buildAlert(), ...input });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
}
const ok = (input: Record<string, unknown>) => expect(issues(input)).toEqual([]);
const bad = (input: Record<string, unknown>) => expect(issues(input)).not.toEqual([]);

describe('AlertSchema (DATA_MODEL §3.12, spec 004 AC17)', () => {
  it('factory builds the AC17 stage-note shape', () => {
    const alert = buildAlert();
    expect(AlertSchema.parse(alert)).toEqual(alert);
    expect(alert).toMatchObject({
      kind: 'stage_note',
      source: 'rules',
      status: 'unread',
      refinementStatus: 'not_applicable',
      relatedType: 'meal_item',
    });
  });

  it('is strict', () => {
    bad({ extra: true });
  });

  it('message is required, 1–600 chars', () => {
    const input: Record<string, unknown> = { ...buildAlert() };
    delete input.message;
    expect(AlertSchema.safeParse(input).success).toBe(false);
    bad({ message: '' });
    ok({ message: 'm'.repeat(600) });
    bad({ message: 'm'.repeat(601) });
  });

  it('dedupKey is required', () => {
    const input: Record<string, unknown> = { ...buildAlert() };
    delete input.dedupKey;
    expect(AlertSchema.safeParse(input).success).toBe(false);
    bad({ dedupKey: '' });
  });

  it('messageKey / messageParams are optional; params are string → string', () => {
    const input: Record<string, unknown> = { ...buildAlert(), source: 'ai', aiModel: 'm', supersedesId: buildAlert().id };
    delete input.messageKey;
    delete input.messageParams;
    expect(AlertSchema.safeParse(input).success).toBe(true);
    ok({ messageKey: 'constraint.match', messageParams: { constraints: 'lactose' } });
    bad({ messageParams: { constraints: 1 } });
  });

  it('validates enums', () => {
    bad({ kind: 'info' });
    bad({ status: 'new' });
    ok({ status: 'read', readAt: '2026-10-24T18:00:00.000Z' });
    ok({ status: 'dismissed' });
    bad({ relatedType: 'food' });
    for (const t of ['meal', 'reaction', 'daily_health', 'exercise_session']) ok({ relatedType: t });
    ok({ relatedType: 'day', relatedId: '2026-10-24' });
    bad({ stageCode: 'liquid' });
    for (const s of ['pending', 'done', 'failed', 'skipped', 'not_applicable']) ok({ refinementStatus: s });
    bad({ refinementStatus: 'queued' });
  });

  it('refinementAttempts int 0–3; aiModel ≤ 80', () => {
    ok({ refinementAttempts: 0 });
    ok({ refinementAttempts: 3 });
    bad({ refinementAttempts: 4 });
    bad({ refinementAttempts: 1.5 });
    bad({ source: 'ai', aiModel: 'x'.repeat(81) });
  });

  it('invariant 6: source "static" ⇔ kind "red_flag"', () => {
    expect(issues({ source: 'static' })).toEqual([`source:${ALERT_ISSUES.staticSourceMismatch}`]);
    expect(issues({ kind: 'red_flag' })).toEqual([`source:${ALERT_ISSUES.staticSourceMismatch}`]);
    expect(issues({ kind: 'red_flag', source: 'rules' })).toEqual([`source:${ALERT_ISSUES.staticSourceMismatch}`]);
    ok({ kind: 'red_flag', source: 'static', ruleId: 'redflag.fever', dedupKey: 'redflag.fever:2026-10-24' });
    ok({ kind: 'stage_note', source: 'ai' });
  });

  it('relatedParentId and supersedesId must be UUIDs', () => {
    bad({ relatedParentId: 'meal-1' });
    bad({ supersedesId: 'x' });
  });
});
