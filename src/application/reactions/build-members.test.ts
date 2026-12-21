// Spec 005 B4 (AC12): member building — shared fields, per-member fields, group id only for ≥ 2, derived localDate.
import { describe, expect, it } from 'vitest';
import { buildMembers, type SharedReactionFields } from './build-members';

const shared: SharedReactionFields = {
  observedAt: '2026-10-25T04:30:00.000Z', // 23:30 Chicago on Oct 24
  tz: 'America/Chicago',
  mealIds: ['c4b3a291-8f7e-4d6c-9b5a-4e3d2c1b0a99'],
  notFoodRelated: false,
  onsetMinutes: 30,
};
const ids = ['00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002'];
const GROUP = '00000000-0000-4000-8000-000000000099';

describe('buildMembers', () => {
  it('single symptom: no entryGroupId; localDate from observedAt in the entry zone (late evening)', () => {
    const [member] = buildMembers({
      shared,
      symptoms: [{ code: 'lower_gi.gas', group: 'lower_gi', severity: 3 }],
      ids,
      entryGroupId: GROUP,
    });
    expect(member).toEqual({
      id: ids[0],
      observedAt: shared.observedAt,
      tz: 'America/Chicago',
      localDate: '2026-10-24',
      mealIds: shared.mealIds,
      notFoodRelated: false,
      symptomCode: 'lower_gi.gas',
      symptomGroup: 'lower_gi',
      severity: 3,
      onsetMinutes: 30,
    });
  });

  it('two symptoms: same entryGroupId; localDate in another zone follows that zone', () => {
    const members = buildMembers({
      shared: { ...shared, tz: 'Europe/Berlin', notes: ' ', durationMinutes: 15 },
      symptoms: [
        { code: 'lower_gi.gas', group: 'lower_gi', severity: 3 },
        { code: 'lower_gi.bloating', group: 'lower_gi', severity: 5 },
      ],
      ids,
      entryGroupId: GROUP,
    });
    expect(members.map((m) => [m.id, m.entryGroupId, m.localDate, m.severity, m.durationMinutes, m.notes])).toEqual([
      [ids[0], GROUP, '2026-10-25', 3, 15, undefined],
      [ids[1], GROUP, '2026-10-25', 5, 15, undefined],
    ]);
  });

  it('not food-related: mealIds [] and no onset', () => {
    const [member] = buildMembers({
      shared: { ...shared, notFoodRelated: true },
      symptoms: [{ code: 'systemic.fatigue', group: 'systemic', severity: 3 }],
      ids,
      entryGroupId: GROUP,
    });
    expect(member?.mealIds).toEqual([]);
    expect(member?.onsetMinutes).toBeUndefined();
  });

  it('throws when an id is missing', () => {
    expect(() =>
      buildMembers({
        shared,
        symptoms: [{ code: 'lower_gi.gas', group: 'lower_gi', severity: 3 }],
        ids: [],
        entryGroupId: GROUP,
      }),
    ).toThrow(RangeError);
  });
});
