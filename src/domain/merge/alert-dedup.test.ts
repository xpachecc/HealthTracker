// Spec 007 T32 (AC33): merged live alerts sharing a dedupKey keep the earliest createdAt; the others are soft-deleted.
import { describe, expect, it } from 'vitest';
import minimal from '../../test/fixtures/export/v1-minimal.json';
import { buildAlert } from '../../test/factories';
import { ExportEnvelopeV1Schema } from '../schemas/export-envelope';
import { dedupAlerts } from './alert-dedup';
import { planMerge } from './plan';

const NOW = '2026-11-03T12:00:00.000Z';
const KEY = 'redflag.fever:2026-10-23';
const redFlag = (id: string, createdAt: string, extra: Partial<Parameters<typeof buildAlert>[0]> = {}) =>
  buildAlert({
    id,
    createdAt,
    updatedAt: createdAt,
    kind: 'red_flag',
    source: 'static',
    message: 'Noted: fever. Consider mentioning it to your care team.',
    messageKey: 'redflag.fever',
    messageParams: {},
    relatedType: 'reaction',
    relatedId: '5a000000-0000-4000-8000-000000000009',
    relatedParentId: undefined,
    stageCode: undefined,
    ruleId: 'redflag.fever',
    dedupKey: KEY,
    refinementStatus: undefined,
    ...extra,
  });

const a = redFlag('5a000000-0000-4000-8000-000000000001', '2026-10-23T10:00:00.000Z');
const b = redFlag('5a000000-0000-4000-8000-000000000002', '2026-10-23T09:00:00.000Z');
const c = redFlag('5a000000-0000-4000-8000-000000000003', '2026-10-23T11:00:00.000Z');

describe('dedupAlerts (T32)', () => {
  it('keeps the earliest createdAt and soft-deletes the rest with now', () => {
    const removed = dedupAlerts([a, b, c], NOW);
    expect(removed.map((alert) => alert.id).sort()).toEqual([a.id, c.id]);
    for (const alert of removed) expect(alert).toMatchObject({ deletedAt: NOW, updatedAt: NOW });
  });

  it('ignores tombstones and distinct keys', () => {
    expect(dedupAlerts([a, { ...b, deletedAt: '2026-10-24T00:00:00.000Z' }], NOW)).toEqual([]);
    expect(dedupAlerts([a, { ...b, dedupKey: 'redflag.fever:2026-10-24' }], NOW)).toEqual([]);
  });

  it('breaks a createdAt tie by id', () => {
    const twin = { ...c, createdAt: a.createdAt };
    expect(dedupAlerts([twin, a], NOW).map((alert) => alert.id)).toEqual([c.id]);
  });

  it('planMerge soft-deletes the later duplicate across local and incoming rows', () => {
    const env = ExportEnvelopeV1Schema.parse(structuredClone(minimal));
    env.tables.settings = [];
    env.tables.alerts = [b];
    const local = { ...ExportEnvelopeV1Schema.parse(structuredClone(minimal)).tables, alerts: [a] };
    const plan = planMerge(env, local, NOW);
    expect(plan.writes.alerts).toEqual([b, { ...a, deletedAt: NOW, updatedAt: NOW }]);
    expect(plan.counts.alerts).toEqual({ inserted: 1, updated: 1 });
  });
});
