import { afterEach, describe, expect, it } from 'vitest';
import { buildProfile } from '../../test/factories';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import { bowelDefaultEnabled, hasOstomy, ostomyDefaultEnabled } from './ostomy-bowel-defaults';

describe('hasOstomy and module defaults (AC30)', () => {
  it.each([
    ['colostomy', true],
    ['ileostomy', true],
    ['none', false],
  ] as const)('ostomy %s → hasOstomy %s', (ostomy, expected) => {
    const profile = buildProfile({ ostomy });
    expect(hasOstomy(profile)).toBe(expected);
    expect(ostomyDefaultEnabled(profile)).toBe(expected);
    expect(bowelDefaultEnabled(profile)).toBe(!expected);
  });

  it('an unanswered ostomy question or no profile → bowel on, ostomy off', () => {
    for (const profile of [buildProfile(), undefined]) {
      expect(hasOstomy(profile)).toBe(false);
      expect(ostomyDefaultEnabled(profile)).toBe(false);
      expect(bowelDefaultEnabled(profile)).toBe(true);
    }
  });
});

describe('registry wiring (AC30, AC31 registry side)', () => {
  let test: TestServices;

  afterEach(async () => {
    await test.modules.refresh();
    await test.dispose();
  });

  const enabled = () => ({ ostomy: test.modules.isEnabled('ostomy'), bowel: test.modules.isEnabled('bowel') });

  /** Resolves after the registry's next re-evaluation (it reloads on profile.updated / settings.updated). */
  const nextRefresh = () =>
    new Promise<void>((resolve) => {
      const unsubscribe = test.modules.subscribe(() => {
        unsubscribe();
        resolve();
      });
    });

  it('no profile → bowel on, ostomy off', async () => {
    test = await createTestServices();
    expect(enabled()).toEqual({ ostomy: false, bowel: true });
  });

  it('re-evaluates after profile updates: ileostomy → none', async () => {
    test = await createTestServices();
    let refreshed = nextRefresh();
    await test.services.profile.saveSetupStep('ostomy', { ostomy: 'ileostomy' });
    await refreshed;
    expect(enabled()).toEqual({ ostomy: true, bowel: false });

    refreshed = nextRefresh();
    await test.services.profile.update({ ostomy: 'none' });
    await refreshed;
    expect(enabled()).toEqual({ ostomy: false, bowel: true });
  });

  it('a settings override wins over the profile default', async () => {
    test = await createTestServices();
    let refreshed = nextRefresh();
    await test.services.profile.saveSetupStep('ostomy', { ostomy: 'colostomy' });
    await refreshed;

    refreshed = nextRefresh();
    await test.services.settings.update({ modules: { bowel: true, ostomy: false } });
    await refreshed;
    expect(enabled()).toEqual({ ostomy: false, bowel: true });
  });

  it('after an ostomy change clears overrides, the new defaults apply', async () => {
    test = await createTestServices();
    await test.services.profile.saveSetupStep('ostomy', { ostomy: 'none' });
    await test.services.settings.update({ modules: { bowel: false } });
    await test.modules.refresh();
    expect(enabled()).toEqual({ ostomy: false, bowel: false });

    await test.services.profile.update({ ostomy: 'ileostomy' });
    await test.modules.refresh();
    expect(enabled()).toEqual({ ostomy: true, bowel: false });
    expect((await test.services.settings.get()).modules).toEqual({});
  });
});
