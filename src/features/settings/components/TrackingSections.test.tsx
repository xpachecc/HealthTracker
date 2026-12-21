import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { ServicesProvider } from '../../../app/providers';
import type { ReleaseFlag } from '../../../application/modules/feature-flags';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { TrackingSections } from './TrackingSections';

let test: TestServices;

afterEach(async () => {
  cleanup();
  await test.modules.refresh();
  await test.dispose();
});

async function renderSections(flags: ReleaseFlag[] = []) {
  test = await createTestServices({ flags });
  render(
    <ServicesProvider services={test}>
      <TrackingSections />
    </ServicesProvider>,
  );
  await waitFor(() => expect(screen.getByRole('switch', { name: 'Bowel movements' })).toBeEnabled());
}

const switchNames = () => screen.getAllByRole('switch').map((el) => el.closest('label')?.textContent);

describe('Tracking sections (AC31)', () => {
  it('lists the optional modules from the registry (v1: Bowel movements, Ostomy output) with their current state', async () => {
    await renderSections();
    expect(switchNames()).toEqual(['Ostomy output', 'Bowel movements']);
    // No profile → bowel on, ostomy off (AC30 defaults).
    expect(screen.getByRole('switch', { name: 'Bowel movements' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Ostomy output' })).not.toBeChecked();
  });

  it('includes release-flag-on optional modules but never ai-notes', async () => {
    await renderSections(['VITE_FLAG_EXERCISE', 'VITE_FLAG_AI_NOTES']);
    expect(switchNames()).toEqual(['Ostomy output', 'Bowel movements', 'Exercise']);
  });

  it('toggling writes settings.modules[id] once; the registry follows; logged data and the profile are unchanged', async () => {
    await renderSections();
    await test.services.profile.saveSetupStep('ostomy', { ostomy: 'none' });
    const profileBefore = await test.repos.profile.get();
    const dataBefore = { meals: await test.db.meals.count(), dailyHealth: await test.db.dailyHealth.count(), reactions: await test.db.reactions.count() };
    const settingsChanges = async () => (await test.db.changes.toArray()).filter((c) => c.entity === 'settings').length;
    const before = await settingsChanges();

    await userEvent.click(screen.getByRole('switch', { name: 'Ostomy output' }));

    await waitFor(async () => expect((await test.services.settings.get()).modules).toEqual({ ostomy: true }));
    expect(await settingsChanges()).toBe(before + 1);
    await waitFor(() => expect(test.modules.isEnabled('ostomy')).toBe(true));
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Ostomy output' })).toBeChecked());

    await userEvent.click(screen.getByRole('switch', { name: 'Bowel movements' }));
    await waitFor(() => expect(test.modules.isEnabled('bowel')).toBe(false));
    expect((await test.services.settings.get()).modules).toEqual({ ostomy: true, bowel: false });

    expect(await test.repos.profile.get()).toEqual(profileBefore);
    expect({ meals: await test.db.meals.count(), dailyHealth: await test.db.dailyHealth.count(), reactions: await test.db.reactions.count() }).toEqual(
      dataBefore,
    );
  });
});
