import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import { ServicesProvider } from '../providers';
import { createRoutes } from '../router';
import { BottomNavContainer } from './BottomNavContainer';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices();
  await test.repos.profile.put({ id: 'patient-profile', onboardingCompletedAt: '2026-10-20T09:00:00.000Z', allergies: [], intolerances: [], preferences: [], careTeam: [] });
});

afterEach(async () => {
  await test.dispose();
});

function renderApp(path: string) {
  const router = createMemoryRouter(createRoutes({ modules: test.modules.enabled(), nav: <BottomNavContainer /> }), {
    initialEntries: [path],
  });
  render(
    <ServicesProvider services={test}>
      <RouterProvider router={router} />
    </ServicesProvider>,
  );
  return router;
}

describe('bottom nav wiring (AC17)', () => {
  it('shows exactly Today · Journal · Add · Progress · More with labels', async () => {
    renderApp('/today');
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    expect(within(nav).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Today', 'Journal', 'Add', 'Progress', 'More']);
  });

  it.each([
    ['/today', 'Today'],
    ['/journal/2026-10-23', 'Journal'],
    ['/progress/foods', 'Progress'],
    ['/more', 'More'],
  ])('on %s marks %s with aria-current="page"', async (path, active) => {
    renderApp(path);
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    const current = within(nav)
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'page')
      .map((link) => link.textContent);
    expect(current).toEqual([active]);
  });

  it('links navigate between tabs', async () => {
    const router = renderApp('/today');
    await userEvent.click(await screen.findByRole('link', { name: 'Journal' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/journal'));
  });

  it('Add opens the sheet without changing the URL', async () => {
    const router = renderApp('/journal');
    await userEvent.click(await screen.findByRole('button', { name: 'Add' }));
    expect(screen.getByRole('dialog', { name: 'Add' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/journal');
    await act(async () => undefined);
  });
});
