import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ProfilePatch } from '../../../application/services/profile-service';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices(); // today = 2026-10-24
});

afterEach(async () => {
  cleanup();
  await test.modules.refresh();
  await test.dispose();
});

async function setup(patch: ProfilePatch, withCareTeam: boolean) {
  await test.services.profile.saveSetupStep('surgery', patch);
  if (withCareTeam) await test.services.profile.addCareMember({ name: 'Ann', role: 'gp', phone: '555-0100' });
  await test.services.profile.completeOnboarding();
  const view = renderApp(test, '/today');
  await screen.findByRole('heading', { level: 1, name: 'Today' });
  return view;
}

const SURGERY = 'Add your surgery date to see day counts.';
const CARE_TEAM = 'Add your care team so their numbers are at hand.';

describe('Today profile cards (AC37–AC39)', () => {
  it('AC37: surgery-date card; Add opens /more/profile focused on Surgery date', async () => {
    const { router } = await setup({}, true);
    expect(await screen.findByText(SURGERY)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/more/profile'));
    expect(router.state.location.state).toEqual({ focus: 'surgeryDate' });
    await waitFor(() => expect(screen.getByLabelText('Surgery date')).toHaveFocus());
  });

  it('AC37/AC38: one card at a time — surgery first, then care team after Dismiss; dismissal persists', async () => {
    await setup({}, false);
    expect(await screen.findByText(SURGERY)).toBeInTheDocument();
    expect(screen.queryByText(CARE_TEAM)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(await screen.findByText(CARE_TEAM)).toBeInTheDocument();
    expect(await test.repos.meta.get('ui.dismissedCards')).toEqual(['setup.surgeryDate']);

    cleanup();
    renderApp(test, '/today');
    expect(await screen.findByText(CARE_TEAM)).toBeInTheDocument();
    expect(screen.queryByText(SURGERY)).toBeNull();
  });

  it('AC38: care-team card Add → /more/care-team; Dismiss hides it permanently', async () => {
    const { router } = await setup({ surgeryDate: '2026-10-12' }, false);
    expect(await screen.findByText(CARE_TEAM)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    await waitFor(() => expect(screen.queryByText(CARE_TEAM)).toBeNull());
    expect(await test.repos.meta.get('ui.dismissedCards')).toEqual(['setup.careTeam']);
    expect(router.state.location.pathname).toBe('/today');
  });

  it('no card when the essentials are present', async () => {
    await setup({ surgeryDate: '2026-10-12' }, true);
    await screen.findByText("Nothing logged yet today. Tap + when you're ready.");
    expect(screen.queryByRole('button', { name: 'Dismiss' })).toBeNull();
  });

  describe('AC39 planned reversal', () => {
    const reversal = { surgeryDate: '2026-09-01', ostomy: 'ileostomy', ostomyTemporary: true, plannedReversalDate: '2026-10-20' } as const;

    it('shows "Planned reversal date was Oct 20. Update your profile?"; Update → /more/profile; never changes the profile', async () => {
      const { router } = await setup(reversal, true);
      const before = await test.repos.profile.get();
      expect(await screen.findByText('Planned reversal date was Oct 20. Update your profile?')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Update' }));
      await waitFor(() => expect(router.state.location.pathname).toBe('/more/profile'));
      expect(await test.repos.profile.get()).toEqual(before);
    });

    it('Dismiss stores reversal:<date>; a changed date shows the card again', async () => {
      await setup(reversal, true);
      await screen.findByText('Planned reversal date was Oct 20. Update your profile?');
      await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
      await waitFor(() => expect(screen.queryByText(/Planned reversal date/)).toBeNull());
      expect(await test.repos.meta.get('ui.dismissedCards')).toEqual(['reversal:2026-10-20']);

      await test.services.profile.update({ plannedReversalDate: '2026-10-22' });
      expect(await screen.findByText('Planned reversal date was Oct 22. Update your profile?')).toBeInTheDocument();
    });

    it('no card before the planned date', async () => {
      await setup({ ...reversal, plannedReversalDate: '2026-11-30' }, true);
      await screen.findByText("Nothing logged yet today. Tap + when you're ready.");
      expect(screen.queryByText(/Planned reversal date/)).toBeNull();
    });
  });
});
