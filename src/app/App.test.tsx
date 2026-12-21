import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestServices, type TestServices } from '../test/utils/createTestServices';
import { App } from './App';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices();
  await test.repos.profile.put({ id: 'patient-profile', onboardingCompletedAt: '2026-10-20T09:00:00.000Z', allergies: [], intolerances: [], preferences: [], careTeam: [] });
  window.history.replaceState(null, '', '/journal');
});

afterEach(async () => {
  await test.dispose();
});

describe('App router (review 001 #3)', () => {
  it('keeps the same router and screen when the set of enabled modules changes', async () => {
    const added = vi.spyOn(window, 'addEventListener');
    const removed = vi.spyOn(window, 'removeEventListener');
    const popstateCount = (spy: typeof added) => spy.mock.calls.filter(([type]) => type === 'popstate').length;
    const { unmount } = render(<App services={test} />);
    const heading = await screen.findByRole('heading', { level: 1, name: 'Journal' });
    const listenersBefore = popstateCount(added) - popstateCount(removed);
    expect(test.modules.isEnabled('ostomy')).toBe(false);

    const changed = new Promise<void>((resolve) => test.modules.subscribe(resolve));
    await act(async () => {
      await test.services.settings.update({ modules: { ostomy: true } });
      await changed;
    });
    expect(test.modules.isEnabled('ostomy')).toBe(true);

    // Same DOM node, and no extra (leaked) router history listener.
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Journal' })).toBe(heading));
    expect(popstateCount(added) - popstateCount(removed)).toBe(listenersBefore);
    unmount();
    added.mockRestore();
    removed.mockRestore();
  });
});
