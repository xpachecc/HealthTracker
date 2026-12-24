// Spec 006 D6 Journal part: T30 RTL part (AC30 Journal day → check-in for that date, Done returns there with the
// notice), T33 (AC33 no "Checked in" and no missed-day copy for a day without a check-in). Since spec 016 a day shows the
// same check-in card as Today, and Add for that day offers Check-in too.
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FixedClock } from '../../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';

const NOW = '2026-10-25T01:30:00.000Z'; // Oct 24, 20:30 Chicago
const PAST = '2026-10-23';
let test: TestServices;

beforeEach(async () => {
  test = await createTestServices({ clock: new FixedClock(NOW, 'America/Chicago') });
  await test.services.profile.completeOnboarding();
});

afterEach(async () => {
  cleanup();
  await test.dispose();
});

const PROMPT = 'How did you feel?';
const card = (name: string) => screen.findByRole('group', { name });

describe('T30 — past-day check-in from the Journal (AC30)', () => {
  it('Check in opens that date; Done returns to the Journal day, which now says "Checked in"', async () => {
    const user = userEvent.setup();
    const { router } = renderApp(test, `/journal/${PAST}`);
    await user.click(within(await card(PROMPT)).getByRole('button', { name: /Check in/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/log/checkin/${PAST}`));
    expect(await screen.findByRole('heading', { level: 1, name: 'Check-in · Oct 23' })).toBeInTheDocument();
    await user.click(within(screen.getByRole('radiogroup', { name: 'Mood' })).getByRole('radio', { name: /^6,/ }));
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/journal/${PAST}`));
    expect((await test.repos.dailyHealth.getByLocalDate(PAST))?.mood).toBe(6);
    expect(await card('Checked in')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: PROMPT })).not.toBeInTheDocument();
  });

  it('Edit on a day with a check-in opens that day’s check-in', async () => {
    await test.services.dailyHealth.patch(PAST, { overall: 5 });
    const user = userEvent.setup();
    const { router } = renderApp(test, `/journal/${PAST}`);
    const checkedIn = await card('Checked in');
    expect(checkedIn).toHaveTextContent('Checked in · Overall 5');
    await user.click(within(checkedIn).getByRole('button', { name: 'Edit' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/log/checkin/${PAST}`));
  });

  it('a red flag from a Journal-day check-in shows the notice on the Journal day', async () => {
    const user = userEvent.setup();
    const { router } = renderApp(test, `/journal/${PAST}`);
    await user.click(within(await card(PROMPT)).getByRole('button', { name: /Check in/ }));
    await user.click(
      within(await screen.findByRole('radiogroup', { name: 'Pain' })).getByRole('radio', { name: /^8,/ }),
    );
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/journal/${PAST}`));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Noted: pain at 8/10. Consider mentioning it to your care team.',
    );
  });
});

describe('T33 — day without a check-in (AC33)', () => {
  it('not "Checked in", and no missed-day copy', async () => {
    renderApp(test, `/journal/${PAST}`);
    expect(await card(PROMPT)).toBeInTheDocument();
    expect(screen.queryByText(/Checked in/)).not.toBeInTheDocument();
    expect(document.body.textContent ?? '').not.toMatch(/miss/i);
  });
});
