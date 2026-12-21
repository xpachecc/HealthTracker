import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices();
  for (const step of ['surgery', 'ostomy', 'stage'] as const) await test.services.profile.saveSetupStep(step, {});
});

afterEach(async () => {
  cleanup();
  await test.modules.refresh();
  await test.dispose();
});

async function open() {
  const view = renderApp(test, '/setup/constraints');
  await screen.findByRole('heading', { level: 1, name: 'Foods to watch' });
  return view;
}

async function addSuggestion(list: string, label: string) {
  await userEvent.click(screen.getByRole('button', { name: `+ Add — ${list}` }));
  await userEvent.click(within(screen.getByRole('group', { name: `Suggestions for ${list}` })).getByRole('button', { name: label }));
}

describe('/setup/constraints (AC12, AC13)', () => {
  it('shows the three lists and Step 4 of 5', async () => {
    await open();
    for (const name of ['Allergies', 'Intolerances', 'Preferences']) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument();
    }
    expect(screen.getByText('Step 4 of 5')).toBeInTheDocument();
  });

  it('Next saves codes and trimmed free text per list, records step 4, goes to /setup/care-team', async () => {
    const { router } = await open();
    await addSuggestion('Intolerances', 'Lactose');
    await addSuggestion('Preferences', 'Vegetarian');
    await userEvent.click(screen.getByRole('button', { name: '+ Add — Allergies' }));
    await userEvent.type(screen.getByLabelText('Add to Allergies'), ' Kiwi {Enter}');
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/care-team'));
    expect(await test.repos.profile.get()).toMatchObject({ allergies: ['Kiwi'], intolerances: ['lactose'], preferences: ['vegetarian'] });
    expect(await test.repos.meta.get('onboardingStep')).toBe(4);
  });

  it('Skip saves nothing', async () => {
    const { router } = await open();
    await addSuggestion('Intolerances', 'Gluten');
    await userEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/care-team'));
    expect((await test.repos.profile.get())?.intolerances).toEqual([]);
  });

  it('restores unsaved lists from the setup-constraints draft', async () => {
    const first = await open();
    await addSuggestion('Intolerances', 'Caffeine');
    await waitFor(async () => expect((await test.db.drafts.get('setup-constraints'))?.data).toMatchObject({ intolerances: ['caffeine'] }), {
      timeout: 2000,
    });
    first.unmount();
    await open();
    expect(screen.getByRole('button', { name: 'Remove Caffeine' })).toBeInTheDocument();
  });
});
