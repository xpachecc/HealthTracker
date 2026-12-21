// Spec 004 D8 service part: markRead writes status, readAt and a change row; markAllRead.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildAlert } from '../../test/factories/alert';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';

let test: TestServices;
const NOW = '2026-10-24T13:05:00.000Z';
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

beforeEach(async () => {
  test = await createTestServices();
  for (const n of [1, 2, 3]) {
    const alert: Record<string, unknown> = { ...buildAlert({ id: id(n), dedupKey: `stage:${id(n)}:x` }) };
    for (const key of ['createdAt', 'updatedAt', 'schemaVersion']) delete alert[key];
    await test.repos.alerts.put(alert as Parameters<typeof test.repos.alerts.put>[0]);
  }
});

afterEach(async () => {
  await test.dispose();
});

const changes = async (alertId: string) =>
  (await test.db.changes.toArray()).filter((c) => c.entity === 'alerts' && c.entityId === alertId);

describe('AlertService', () => {
  it('markRead sets status read + readAt and writes one change row', async () => {
    test.clock.advance(60_000);
    expect(await test.services.alerts.markRead(id(1))).toBe(true);
    expect(await test.repos.alerts.get(id(1))).toMatchObject({ status: 'read', readAt: '2026-10-24T13:06:00.000Z' });
    expect(await changes(id(1))).toHaveLength(2);
  });

  it('markRead on a read or unknown alert writes nothing', async () => {
    await test.services.alerts.markRead(id(1));
    expect(await test.services.alerts.markRead(id(1))).toBe(false);
    expect(await test.services.alerts.markRead(id(99))).toBe(false);
    expect(await changes(id(1))).toHaveLength(2);
  });

  it('markAllRead marks every live unread alert', async () => {
    await test.repos.alerts.softDelete(id(3));
    expect(await test.services.alerts.markAllRead()).toBe(2);
    expect(await test.repos.alerts.listUnread()).toEqual([]);
    expect((await test.db.alerts.get(id(3)))?.status).toBe('unread');
    expect((await test.repos.alerts.get(id(2)))?.readAt).toBe(NOW);
  });
});

describe('AlertService.markMealNotesRead (004-E7)', () => {
  it("marks only that meal's live unread notes read, in one call", async () => {
    const meal = { id: '50000000-0000-4000-8000-000000000001', items: [{ id: id(111) }, { id: id(112) }] };
    for (const n of [11, 12]) {
      const row: Record<string, unknown> = {
        ...buildAlert({ id: id(n), relatedId: id(100 + n), relatedParentId: meal.id, dedupKey: `stage:${id(n)}:x` }),
      };
      for (const key of ['createdAt', 'updatedAt', 'schemaVersion']) delete row[key];
      await test.repos.alerts.put(row as Parameters<typeof test.repos.alerts.put>[0]);
    }
    expect(await test.services.alerts.markMealNotesRead(meal)).toBe(2);
    expect((await test.repos.alerts.get(id(11)))?.status).toBe('read');
    expect((await test.repos.alerts.get(id(1)))?.status).toBe('unread');
    expect(await test.services.alerts.markMealNotesRead(meal)).toBe(0);
  });
});

describe('red-flag notice read state (spec 005 T29 service part, T32)', () => {
  async function logFlags() {
    return test.services.reactions.logReaction({
      observedAt: NOW,
      mealIds: [],
      notFoodRelated: true,
      symptoms: [
        { code: 'pain_site.bleeding', severity: 2 },
        { code: 'systemic.fever', severity: 2 },
      ],
    });
  }

  it('T29: unread red flags are listed for the Today notice until read', async () => {
    const { redFlags } = await logFlags();
    // Same createdAt (fixed clock): compare as sets; the notice orders lines by rule.
    expect((await test.repos.alerts.listUnreadRedFlags()).map((a) => a.id).sort()).toEqual(
      redFlags.map((a) => a.id).sort(),
    );
    expect(await test.services.alerts.markRead(redFlags[0]?.id ?? '')).toBe(true);
    expect((await test.repos.alerts.listUnreadRedFlags()).map((a) => a.id)).toEqual([redFlags[1]?.id]);
  });

  it('T32: one Dismiss marks every alert of the notice read in one transaction (one change row each)', async () => {
    const { redFlags } = await logFlags();
    expect(redFlags).toHaveLength(2);
    test.clock.advance(60_000);
    const before = await test.db.changes.count();
    expect(await test.services.alerts.markRead(redFlags.map((a) => a.id))).toBe(true);
    for (const alert of redFlags) {
      expect(await test.repos.alerts.get(alert.id)).toMatchObject({
        status: 'read',
        readAt: '2026-10-24T13:06:00.000Z',
      });
    }
    expect(await test.db.changes.count()).toBe(before + 2);
    expect(await test.repos.alerts.listUnreadRedFlags()).toEqual([]);
    expect(await test.services.alerts.markRead(redFlags.map((a) => a.id))).toBe(false);
    expect(await test.db.changes.count()).toBe(before + 2);
  });

  it('stage notes are not part of the red-flag list', async () => {
    await logFlags();
    expect((await test.repos.alerts.listUnreadRedFlags()).every((a) => a.kind === 'red_flag')).toBe(true);
    expect((await test.repos.alerts.listUnread()).length).toBe(5);
  });
});
