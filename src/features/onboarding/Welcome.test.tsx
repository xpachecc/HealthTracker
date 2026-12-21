import { cleanup, screen, waitFor, within } from '@testing-library/react';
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

describe('/welcome (AC1)', () => {
  it('shows the intro and the three UX §6.1 statements, with Get started', async () => {
    renderApp(test, '/welcome');
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome' })).toBeInTheDocument();
    const list = screen.getByRole('list');
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent?.replace('✓ ', '')),
    ).toEqual([
      'Everything stays on this phone. No account, no cloud.',
      "It records — it doesn't give medical advice. Follow your care team's guidance.",
      'You can export your data any time.',
    ]);
    expect(screen.getByRole('button', { name: 'Get started' })).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('HealthTracker — Welcome'));
  });

  it('Get started → /setup/surgery', async () => {
    const { router } = renderApp(test, '/welcome');
    await userEvent.click(await screen.findByRole('button', { name: 'Get started' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/surgery'));
  });

  it('offers "Restore from a backup" (spec 007 WelcomeRestoreLink; the flow is tested in data-transfer)', async () => {
    renderApp(test, '/welcome');
    expect(await screen.findByRole('button', { name: 'Restore from a backup' })).toBeInTheDocument();
  });
});
