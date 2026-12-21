import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import { renderApp } from '../../test/utils/renderApp';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices();
});

afterEach(async () => {
  // Unmount first: forms flush pending drafts on unmount, which must happen before the DB is deleted.
  cleanup();
  await test.modules.refresh();
  await test.dispose();
});

async function completeSteps(count: number) {
  const steps = ['surgery', 'ostomy', 'stage', 'constraints', 'careTeam'] as const;
  for (const step of steps.slice(0, count)) await test.services.profile.saveSetupStep(step, {});
}

describe('setup layout (AC19)', () => {
  it.each([
    ['/setup/surgery', 'Step 1 of 5', 'Next'],
    ['/setup/ostomy', 'Step 2 of 5', 'Next'],
    ['/setup/stage', 'Step 3 of 5', 'Next'],
    ['/setup/constraints', 'Step 4 of 5', 'Next'],
    ['/setup/care-team', 'Step 5 of 5', 'Finish'],
  ])('%s shows "%s", Back, Skip for now and %s; no bottom nav', async (path, progress, primary) => {
    renderApp(test, path);
    expect(await screen.findByText(progress)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Back/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Skip for now' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: primary })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull();
  });

  it('Back goes to the previous step, and from step 1 to /welcome', async () => {
    await completeSteps(2);
    const { router } = renderApp(test, '/setup/stage');
    await userEvent.click(await screen.findByRole('button', { name: /Back/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/ostomy'));
    await userEvent.click(await screen.findByRole('button', { name: /Back/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/surgery'));
    await userEvent.click(await screen.findByRole('button', { name: /Back/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/welcome'));
  });
});

describe('resume (AC20)', () => {
  it.each([1, 2, 3, 4])('after completing step %i, reopening lands on the next step', async (k) => {
    await completeSteps(k);
    const { router } = renderApp(test, '/today');
    const expected = ['/setup/surgery', '/setup/ostomy', '/setup/stage', '/setup/constraints', '/setup/care-team'][k];
    await waitFor(() => expect(router.state.location.pathname).toBe(expected));
  });

  it('with a profile but no completed step, reopening lands on step 1', async () => {
    await test.repos.profile.put({ id: 'patient-profile', allergies: [], intolerances: [], preferences: [], careTeam: [] });
    const { router } = renderApp(test, '/');
    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/surgery'));
  });

  it('earlier steps stay reachable (Back) while setup is incomplete', async () => {
    await completeSteps(3);
    const { router } = renderApp(test, '/setup/surgery');
    expect(await screen.findByText('Step 1 of 5')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/setup/surgery');
  });
});

describe('after completion (AC23)', () => {
  beforeEach(async () => {
    await completeSteps(5);
    await test.services.profile.completeOnboarding();
  });

  it.each(['/welcome', '/setup/surgery', '/setup/ostomy', '/setup/stage', '/setup/constraints', '/setup/care-team'])(
    '%s redirects to /today',
    async (path) => {
      const { router } = renderApp(test, path);
      await waitFor(() => expect(router.state.location.pathname).toBe('/today'));
    },
  );
});
