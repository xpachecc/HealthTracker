import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createModuleRegistry } from '../application/modules/module-registry';
import type { ModuleDefinition } from '../application/modules/types';
import { moduleDefinitions } from './modules';
import { createTestServices, type TestServices } from '../test/utils/createTestServices';
import { ErrorBoundary } from './ErrorBoundary';
import { ServicesProvider } from './providers';
import { createRoutes } from './router';
import { PROGRESS_SEGMENT_KEY } from './shell/ProgressScreen';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices();
  localStorage.clear();
});

afterEach(async () => {
  await test.dispose();
});

async function completeOnboarding() {
  await test.repos.profile.put({ id: 'patient-profile', onboardingCompletedAt: '2026-10-20T09:00:00.000Z', allergies: [], intolerances: [], preferences: [], careTeam: [] });
}

function ThrowingScreen(): never {
  throw new Error('secret entry content');
}

const stubModule: ModuleDefinition = {
  id: 'exercise',
  required: false,
  defaultEnabled: () => true,
  routes: [
    { path: '/log/test', fullScreen: true, load: async () => ({ default: () => <h1 tabIndex={-1}>Log test</h1> }) },
    { path: '/boom', load: async () => ({ default: ThrowingScreen }) },
  ],
};

/** Services whose registry also contains `extraModules` (route contributions are gated by runtime enablement). */
function withModules(extraModules: ModuleDefinition[]) {
  const modules = createModuleRegistry({
    definitions: [...moduleDefinitions, ...extraModules],
    flags: () => false,
    bus: test.events,
    loadState: async () => ({ modules: {}, profile: undefined }),
  });
  return { ...test, modules };
}

function renderAt(path: string, extraModules: ModuleDefinition[] = []) {
  const services = withModules(extraModules);
  const flagOn = services.modules.all().filter((module) => module.releaseFlag === undefined);
  const router = createMemoryRouter(createRoutes({ modules: flagOn, nav: <nav aria-label="Main">nav</nav> }), {
    initialEntries: [path],
  });
  render(
    <ErrorBoundary onReload={() => undefined}>
      <ServicesProvider services={services}>
        <RouterProvider router={router} />
      </ServicesProvider>
    </ErrorBoundary>,
  );
  return router;
}

describe('first-run guard (AC21; spec 002 AC20)', () => {
  it('redirects to /welcome when there is no profile', async () => {
    const router = renderAt('/today');
    await waitFor(() => expect(router.state.location.pathname).toBe('/welcome'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome' })).toBeInTheDocument();
  });

  it('resumes setup (step after the last completed one) when onboarding is not complete', async () => {
    await test.repos.profile.put({ id: 'patient-profile', allergies: [], intolerances: [], preferences: [], careTeam: [] });
    const router = renderAt('/journal');
    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/surgery'));
  });

  it('lets /setup/* through before setup is complete', async () => {
    const router = renderAt('/setup/ostomy');
    expect(await screen.findByText('Step 2 of 5')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/setup/ostomy');
  });

  it('shows the requested route once onboarding is complete', async () => {
    await completeOnboarding();
    const router = renderAt('/journal');
    expect(await screen.findByRole('heading', { level: 1, name: 'Journal' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/journal');
  });
});

describe('redirects (AC19, AC20)', () => {
  it('sends unknown paths to /today', async () => {
    await completeOnboarding();
    const router = renderAt('/no/such/page');
    await waitFor(() => expect(router.state.location.pathname).toBe('/today'));
  });

  it('sends unknown paths to /welcome while setup is incomplete', async () => {
    const router = renderAt('/no/such/page');
    await waitFor(() => expect(router.state.location.pathname).toBe('/welcome'));
  });

  it('/progress goes to /progress/stage by default', async () => {
    await completeOnboarding();
    const router = renderAt('/progress');
    await waitFor(() => expect(router.state.location.pathname).toBe('/progress/stage'));
  });

  it('/progress goes to the last-used segment', async () => {
    await completeOnboarding();
    localStorage.setItem(PROGRESS_SEGMENT_KEY, 'foods');
    const router = renderAt('/progress');
    await waitFor(() => expect(router.state.location.pathname).toBe('/progress/foods'));
  });

  it('shows only segments of enabled modules (v1: Stage, Foods) and remembers the choice', async () => {
    await completeOnboarding();
    const router = renderAt('/progress/stage');
    const group = await screen.findByRole('radiogroup', { name: 'Progress section' });
    expect([...group.querySelectorAll('[role="radio"]')].map((radio) => radio.textContent?.replace('✓ ', ''))).toEqual(['Stage', 'Foods']);

    await userEvent.click(screen.getByRole('radio', { name: 'Foods' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/progress/foods'));
    expect(localStorage.getItem(PROGRESS_SEGMENT_KEY)).toBe('foods');
  });
});

describe('nav visibility (AC22)', () => {
  it('shows the nav on top-level screens', async () => {
    await completeOnboarding();
    renderAt('/today');
    await screen.findByRole('heading', { level: 1, name: 'Today' });
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
  });

  it.each(['/welcome', '/log/test', '/setup/surgery', '/setup/care-team'])('hides the nav on full-screen route %s', async (path) => {
    if (path === '/log/test') await completeOnboarding();
    renderAt(path, [stubModule]);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull();
  });
});

describe('focus and title (AC23)', () => {
  it('moves focus to the h1 and sets a static title on each route change', async () => {
    await completeOnboarding();
    const router = renderAt('/today');
    const today = await screen.findByRole('heading', { level: 1, name: 'Today' });
    await waitFor(() => expect(today).toHaveFocus());
    expect(document.title).toBe('HealthTracker — Today');

    await act(() => router.navigate('/journal/2026-10-23'));
    const journal = await screen.findByRole('heading', { level: 1, name: /Oct 23|Yesterday/ });
    await waitFor(() => expect(journal).toHaveFocus());
    expect(document.title).toBe('HealthTracker — Journal');
  });
});

describe('placeholder screens (AC24)', () => {
  it.each([
    ['/today', "Nothing logged yet today. Tap + when you're ready."],
    ['/journal', 'Your entries will appear here, grouped by day.'],
    ['/progress/stage', 'No diet stage set yet.'],
    ['/progress/foods', 'Foods you log will appear here so you can keep track of how each one sits with you.'],
  ])('%s shows its empty state', async (path, copy) => {
    await completeOnboarding();
    renderAt(path);
    expect(await screen.findByText(copy)).toBeInTheDocument();
  });
});

describe('module route gating (review 001 #3)', () => {
  it('a registered module route redirects to /today while its module is disabled', async () => {
    await completeOnboarding();
    const disabled: ModuleDefinition = { ...stubModule, id: 'bowel', defaultEnabled: () => false };
    const router = renderAt('/log/test', [disabled]);
    await waitFor(() => expect(router.state.location.pathname).toBe('/today'));
  });
});

describe('error boundary', () => {
  it('shows the calm fallback without error details', async () => {
    await completeOnboarding();
    // React logs caught render errors; keep test output clean.
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      renderAt('/boom', [stubModule]);
      expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong. Your saved data is safe.');
      expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();
      expect(document.body.textContent).not.toContain('secret entry content');
    } finally {
      quiet.mockRestore();
    }
  });
});
