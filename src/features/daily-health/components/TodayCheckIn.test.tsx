// Spec 006 D6: T6 (AC6 Today card states, Quick-add "Done ✓"), T19 Today tile part (AC19 Fluids tile shows the
// override), T22 notice part (AC22 non-modal notice with the exact line on the screen returned to).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ServicesProvider } from '../../../app/providers';
import { BottomNavContainer } from '../../../app/shell/BottomNavContainer';
import { buildMealItem } from '../../../test/factories/meal';
import { FixedClock } from '../../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';

function Where() {
  return <p data-testid="path">{useLocation().pathname}</p>;
}

const NOW = '2026-10-25T01:30:00.000Z'; // Oct 24, 20:30 Chicago
const D = '2026-10-24';
let test: TestServices;

beforeEach(async () => {
  test = await createTestServices({ clock: new FixedClock(NOW, 'America/Chicago') });
  await test.services.profile.completeOnboarding();
  const units = (await test.repos.settings.get()).units;
  await test.services.settings.update({ units: { ...units, fluid: 'ml', temperature: 'c' } });
});

afterEach(async () => {
  cleanup();
  await test.dispose();
});

describe('T6 — Today card and Quick-add tile (AC1, AC6)', () => {
  it('no check-in: "How are you today? [Check in ▸]" opens today’s check-in', async () => {
    const user = userEvent.setup();
    const { router } = renderApp(test, '/today');
    const card = await screen.findByRole('group', { name: 'How are you today?' });
    await user.click(within(card).getByRole('button', { name: 'Check in' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/log/checkin/${D}`));
    expect(await screen.findByRole('heading', { level: 1, name: 'Check-in · Oct 24' })).toBeInTheDocument();
  });

  it('with a check-in: "☀ Checked in · Overall 6 · Pain 3 [Edit]", only set fields', async () => {
    await test.services.dailyHealth.patch(D, { overall: 6, pain: 3, mood: 5 });
    const user = userEvent.setup();
    const { router } = renderApp(test, '/today');
    const card = await screen.findByRole('group', { name: 'Checked in' });
    expect(card).toHaveTextContent('☀ Checked in · Overall 6 · Pain 3');
    expect(card).not.toHaveTextContent('Mood');
    await user.click(within(card).getByRole('button', { name: 'Edit' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/log/checkin/${D}`));
  });

  it('only sleep set: "☀ Checked in" without scale values', async () => {
    await test.services.dailyHealth.patch(D, { sleepHours: 7 });
    renderApp(test, '/today');
    const card = await screen.findByRole('group', { name: 'Checked in' });
    expect(card).toHaveTextContent(/^☀ Checked inEdit$/);
  });

  it('Quick-add Check-in tile shows "Done ✓" once today’s row exists and still opens the form', async () => {
    const user = userEvent.setup();
    const nav = () =>
      render(
        <ServicesProvider services={test}>
          <MemoryRouter initialEntries={['/today']}>
            <BottomNavContainer />
            <Where />
          </MemoryRouter>
        </ServicesProvider>,
      );
    const first = nav();
    await user.click(screen.getByRole('button', { name: 'Add' }));
    const tile = await screen.findByRole('button', { name: /^Check-in/ });
    expect(tile).not.toHaveTextContent('Done');
    first.unmount();
    await test.services.dailyHealth.patch(D, { overall: 6 });
    nav();
    await user.click(screen.getByRole('button', { name: 'Add' }));
    const done = await screen.findByRole('button', { name: /^Check-in/ });
    await waitFor(() => expect(done).toHaveTextContent('Check-inDone ✓'));
    await user.click(done);
    // The dateless route resolves to today's check-in (CheckInRoute).
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent('/log/checkin'));
  });
});

describe('6-tap path (AC2, Phase D exit criteria)', () => {
  it('from the Today card: 5 scale taps + Done store one row with the 5 values', async () => {
    const user = userEvent.setup();
    const { router } = renderApp(test, '/today');
    await user.click(await screen.findByRole('button', { name: 'Check in' }));
    await screen.findByRole('heading', { level: 1, name: 'Check-in · Oct 24' });
    let taps = 0;
    for (const [name, value] of [
      ['Overall', 6],
      ['Energy', 5],
      ['Pain', 3],
      ['Mood', 7],
      ['Appetite', 4],
    ] as const) {
      await user.click(
        within(screen.getByRole('radiogroup', { name })).getByRole('radio', { name: new RegExp(`^${value},`) }),
      );
      taps += 1;
    }
    await user.click(screen.getByRole('button', { name: 'Done' }));
    taps += 1;
    expect(taps).toBe(6);
    await waitFor(() => expect(router.state.location.pathname).toBe('/today'));
    expect(await test.db.dailyHealth.count()).toBe(1);
    expect(await test.repos.dailyHealth.getByLocalDate(D)).toMatchObject({
      overall: 6,
      energy: 5,
      pain: 3,
      mood: 7,
      appetite: 4,
    });
  });
});

describe('T19 Today part — Fluids tile uses the effective total (AC19)', () => {
  it('shows the override; Reset returns to the auto-sum', async () => {
    await test.repos.meals.put({
      id: crypto.randomUUID(),
      eatenAt: '2026-10-24T15:00:00.000Z',
      mealType: 'drink',
      items: [buildMealItem({ id: crypto.randomUUID(), unit: 'ml', quantity: 900, isFluid: true })],
    });
    await test.services.dailyHealth.patch(D, { fluidMlOverride: 1200 });
    renderApp(test, '/today');
    const tile = await screen.findByRole('button', { name: /Fluids/ });
    await waitFor(() => expect(tile).toHaveTextContent('1200 ml'));
    await test.services.dailyHealth.patch(D, { fluidMlOverride: undefined, overall: 5 });
    await waitFor(() => expect(tile).toHaveTextContent('900 ml'));
  });
});

describe('T22 notice part — after Done (AC22)', () => {
  it('38.3 °C → back on Today a non-modal status notice shows the exact line', async () => {
    const user = userEvent.setup();
    const { router } = renderApp(test, '/today');
    await user.click(await screen.findByRole('button', { name: 'Check in' }));
    const temperature = await screen.findByRole('textbox', { name: 'Temperature' });
    await user.type(temperature, '38.3');
    await user.tab();
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/today'));
    const notice = await screen.findByRole('status');
    expect(notice).toHaveTextContent('Noted: temperature 38.3 °C. Consider mentioning it to your care team.');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(notice.querySelector('a[href^="tel:"]')).toBeNull();
    // Other controls stay operable (non-modal).
    expect(screen.getByRole('button', { name: 'Add' })).toBeEnabled();
  });

  it('37.9 °C → no notice', async () => {
    const user = userEvent.setup();
    const { router } = renderApp(test, '/today');
    await user.click(await screen.findByRole('button', { name: 'Check in' }));
    await user.type(await screen.findByRole('textbox', { name: 'Temperature' }), '37.9');
    await user.tab();
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/today'));
    await screen.findByRole('group', { name: 'Checked in' });
    expect(screen.queryByText(/Noted:/)).toBeNull();
  });
});
