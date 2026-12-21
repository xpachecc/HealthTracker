import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices({ locale: 'en-US' });
});

afterEach(async () => {
  await test.dispose();
});

describe('SettingsService.update (AC25 service, AC40)', () => {
  it('writes one change row and emits settings.updated after commit', async () => {
    const changesBefore = await test.db.changes.count();
    const committedThemeAtEmit: string[] = [];
    test.events.on('settings.updated', async () => {
      committedThemeAtEmit.push((await test.db.settings.get('settings'))?.theme ?? 'missing');
    });

    test.clock.advance(60_000);
    const saved = await test.services.settings.update({ theme: 'dark' });

    expect(saved.theme).toBe('dark');
    expect(saved.updatedAt).toBe('2026-10-24T13:06:00.000Z');
    expect(await test.db.changes.count()).toBe(changesBefore + 1);
    const [last] = await test.db.changes.orderBy('seq').reverse().limit(1).toArray();
    expect(last).toMatchObject({ entity: 'settings', entityId: 'settings', op: 'put' });
    await vi.waitFor(() => expect(committedThemeAtEmit).toEqual(['dark']));
  });

  it('changing display units does not touch other tables', async () => {
    const before = { meals: await test.db.meals.count(), dailyHealth: await test.db.dailyHealth.count() };
    await test.services.settings.update({ units: { weight: 'kg', temperature: 'c', fluid: 'ml', distance: 'km' } });
    expect((await test.services.settings.get()).units.weight).toBe('kg');
    expect({ meals: await test.db.meals.count(), dailyHealth: await test.db.dailyHealth.count() }).toEqual(before);
  });

  it('emits nothing and writes nothing when validation fails', async () => {
    const handler = vi.fn();
    test.events.on('settings.updated', handler);
    const changesBefore = await test.db.changes.count();

    await expect(test.services.settings.update({ reactionWindowMinutes: 5 })).rejects.toThrow();

    expect(handler).not.toHaveBeenCalled();
    expect((await test.db.settings.get('settings'))?.reactionWindowMinutes).toBe(360);
    expect(await test.db.changes.count()).toBe(changesBefore);
  });

  it('emits nothing when the transaction aborts', async () => {
    const handler = vi.fn();
    test.events.on('settings.updated', handler);
    const changesPrototype = Object.getPrototypeOf(test.db.changes) as { add: (...args: unknown[]) => Promise<unknown> };
    const spy = vi.spyOn(changesPrototype, 'add').mockRejectedValueOnce(new Error('disk error'));

    await expect(test.services.settings.update({ theme: 'light' })).rejects.toThrow('disk error');
    spy.mockRestore();

    expect(handler).not.toHaveBeenCalled();
    expect((await test.db.settings.get('settings'))?.theme).toBe('system');
  });

  it('get() returns the stored settings', async () => {
    expect((await test.services.settings.get()).units).toEqual({ weight: 'lb', temperature: 'f', fluid: 'fl_oz', distance: 'mi' });
  });
});

describe('SettingsService.hideSymptom / unhideSymptom (spec 005 T16 service part, DM-005-5)', () => {
  it('adds and removes built-in and custom codes; emits settings.updated; idempotent without writes', async () => {
    const events: string[] = [];
    test.events.on('settings.updated', (e) => void events.push(e.type));
    const custom = 'custom:6f5e4d3c-2b1a-4098-8776-655443322110';

    expect((await test.services.settings.hideSymptom('lower_gi.gas')).hiddenSymptomCodes).toEqual(['lower_gi.gas']);
    expect((await test.services.settings.hideSymptom(custom)).hiddenSymptomCodes).toEqual(['lower_gi.gas', custom]);
    const changes = await test.db.changes.count();
    expect((await test.services.settings.hideSymptom(custom)).hiddenSymptomCodes).toEqual(['lower_gi.gas', custom]);
    expect(await test.db.changes.count()).toBe(changes);

    expect((await test.services.settings.unhideSymptom('lower_gi.gas')).hiddenSymptomCodes).toEqual([custom]);
    expect((await test.services.settings.unhideSymptom('lower_gi.gas')).hiddenSymptomCodes).toEqual([custom]);
    expect(await test.db.changes.count()).toBe(changes + 1);
    expect((await test.db.settings.get('settings'))?.hiddenSymptomCodes).toEqual([custom]);
    expect(events).toEqual(['settings.updated', 'settings.updated', 'settings.updated']);
  });
});
