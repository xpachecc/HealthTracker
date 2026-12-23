// Spec 006 D2: T1 (AC1 header copy with fixed clock/tz), T4 (AC4 scales unset, anchors, Clear → undefined), T7 (AC7
// collapsed summaries), Done → finish and return.
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FixedClock } from '../../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';

// 2026-10-25 03:30 UTC = Oct 24, 22:30 in Chicago (UTC is already Oct 25).
const NOW = '2026-10-25T03:30:00.000Z';
const D = '2026-10-24';
let test: TestServices;

beforeEach(async () => {
  test = await createTestServices({ clock: new FixedClock(NOW, 'America/Chicago') });
  await test.services.profile.completeOnboarding();
});

afterEach(async () => {
  cleanup();
  await test.dispose();
});

const stored = () => test.repos.dailyHealth.getByLocalDate(D);

describe('T1 — header (AC1)', () => {
  it('today in clock.tz: "Check-in · Oct 24" and the optional/autosave line', async () => {
    renderApp(test, `/log/checkin/${D}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Check-in · Oct 24' })).toBeInTheDocument();
    expect(screen.getByText('Everything is optional. Saves as you go.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument();
  });

  it('a past date shows that date', async () => {
    renderApp(test, '/log/checkin/2026-09-03');
    expect(await screen.findByRole('heading', { level: 1, name: 'Check-in · Sep 3' })).toBeInTheDocument();
  });
});

describe('T4 — scales (AC4)', () => {
  it('five scales, all unset, with anchors', async () => {
    renderApp(test, `/log/checkin/${D}`);
    await screen.findByRole('heading', { level: 1 });
    for (const name of ['Overall', 'Energy', 'Pain', 'Mood', 'Appetite']) {
      const group = screen.getByRole('radiogroup', { name });
      expect(within(group).queryByRole('radio', { checked: true })).toBeNull();
    }
    expect(screen.getAllByText('0 = Very low')).toHaveLength(4);
    expect(screen.getAllByText('10 = Very good')).toHaveLength(4);
    expect(screen.getAllByText('0 = No pain')).toHaveLength(1);
    expect(screen.getAllByText('10 = Worst imaginable')).toHaveLength(1);
  });

  it('picking a value autosaves; Clear returns the field to unset (undefined)', async () => {
    const user = userEvent.setup();
    renderApp(test, `/log/checkin/${D}`);
    await screen.findByRole('heading', { level: 1 });
    const pain = screen.getByRole('radiogroup', { name: 'Pain' });
    await user.click(within(pain).getByRole('radio', { name: /^3,/ }));
    await user.click(within(screen.getByRole('radiogroup', { name: 'Overall' })).getByRole('radio', { name: /^6,/ }));
    await waitFor(async () => expect(await stored()).toMatchObject({ pain: 3, overall: 6 }), { timeout: 2000 });
    const painPicker = pain.closest('[data-slot="scale"]') as HTMLElement;
    await user.click(within(painPicker).getByRole('button', { name: 'Clear' }));
    expect(within(pain).queryByRole('radio', { checked: true })).toBeNull();
    await waitFor(async () => expect((await stored())?.pain).toBeUndefined(), { timeout: 2000 });
    expect((await stored())?.overall).toBe(6);
  });
});

describe('T7 — collapsed summaries (AC7)', () => {
  it('a section filled before opening shows its summary and expands on tap', async () => {
    await test.services.dailyHealth.patch(D, { overall: 6, pain: 3 });
    const user = userEvent.setup();
    renderApp(test, `/log/checkin/${D}`);
    const summary = await screen.findByRole('button', { name: 'How you feel · Overall 6 · Pain 3, edit' });
    expect(summary).toHaveTextContent('How you feel · Overall 6 · Pain 3');
    expect(screen.queryByRole('radiogroup', { name: 'Overall' })).toBeNull();
    await user.click(summary);
    const overall = screen.getByRole('radiogroup', { name: 'Overall' });
    expect(within(overall).getByRole('radio', { checked: true })).toHaveAccessibleName(/^6,/);
  });

  it('an empty section is expanded', async () => {
    renderApp(test, `/log/checkin/${D}`);
    expect(await screen.findByRole('radiogroup', { name: 'Overall' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /, edit$/ })).toBeNull();
  });
});

describe('Done', () => {
  it('finishes (event) and returns to Today', async () => {
    const saved: string[] = [];
    test.events.on('dailyHealth.saved', (e) => void saved.push(e.localDate));
    const user = userEvent.setup();
    const { router } = renderApp(test, `/log/checkin/${D}`);
    await screen.findByRole('heading', { level: 1 });
    await user.click(within(screen.getByRole('radiogroup', { name: 'Mood' })).getByRole('radio', { name: /^7,/ }));
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/today'));
    expect(saved).toEqual([D]);
    expect((await stored())?.mood).toBe(7);
  });
});
