import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { FixedClock } from '../../../test/utils/FixedClock';
import { renderApp } from '../../../test/utils/renderApp';

let test: TestServices;

afterEach(async () => {
  cleanup();
  await test.modules.refresh();
  await test.dispose();
});

async function setup(clock: FixedClock, dates: { surgeryDate?: string; dischargeDate?: string }) {
  test = await createTestServices({ clock });
  await test.services.profile.saveSetupStep('surgery', dates);
  await test.services.profile.addCareMember({ name: 'Ann', role: 'gp', phone: '555-0100' });
  await test.services.profile.completeOnboarding();
  renderApp(test, '/today');
  await screen.findByRole('heading', { level: 1, name: 'Today' });
}

// 2026-10-24 08:05 in America/Chicago.
const oct24 = () => new FixedClock('2026-10-24T13:05:00.000Z', 'America/Chicago');

describe('Today header day counters (AC24–AC29)', () => {
  it('AC24/AC25: "Day 12 since surgery · Day 7 at home" on 2026-10-24', async () => {
    await setup(oct24(), { surgeryDate: '2026-10-12', dischargeDate: '2026-10-17' });
    expect(await screen.findByText('Day 12 since surgery · Day 7 at home')).toBeInTheDocument();
  });

  it('AC24: surgery day shows "Day 0 since surgery"', async () => {
    await setup(new FixedClock('2026-10-12T15:00:00.000Z', 'America/Chicago'), { surgeryDate: '2026-10-12' });
    expect(await screen.findByText('Day 0 since surgery')).toBeInTheDocument();
  });

  it('AC25: a discharge date after today omits the at-home counter', async () => {
    await setup(oct24(), { surgeryDate: '2026-10-12', dischargeDate: '2026-10-24' });
    expect(await screen.findByText('Day 12 since surgery · Day 0 at home')).toBeInTheDocument();
    cleanup();
    await test.services.profile.update({ dischargeDate: '2026-10-30' });
    renderApp(test, '/today');
    expect(await screen.findByText('Day 12 since surgery')).toBeInTheDocument();
    expect(screen.queryByText(/at home/)).toBeNull();
  });

  it('AC26: missing dates show no counter and no placeholder text', async () => {
    await setup(oct24(), {});
    await screen.findByText("Nothing logged yet today. Tap + when you're ready.");
    expect(screen.queryByText(/since surgery|at home/)).toBeNull();
  });

  it('AC28: a counter switched off in Preferences is hidden', async () => {
    await setup(oct24(), { surgeryDate: '2026-10-12', dischargeDate: '2026-10-17' });
    await screen.findByText('Day 12 since surgery · Day 7 at home');
    await act(() => test.services.settings.update({ dayCounters: { sinceSurgery: false, atHome: true } }));
    expect(await screen.findByText('Day 7 at home')).toBeInTheDocument();
    expect(screen.queryByText(/since surgery/)).toBeNull();
  });

  it('AC29: crossing local midnight updates the counters on day.rolledOver without reload', async () => {
    const clock = new FixedClock('2026-10-25T04:59:00.000Z', 'America/Chicago'); // 23:59 on Oct 24
    await setup(clock, { surgeryDate: '2026-10-12', dischargeDate: '2026-10-17' });
    await screen.findByText('Day 12 since surgery · Day 7 at home');
    clock.advance(2 * 60_000);
    act(() => test.events.emit({ type: 'day.rolledOver', localDate: '2026-10-25' }));
    await waitFor(() => expect(screen.getByText('Day 13 since surgery · Day 8 at home')).toBeInTheDocument());
  });
});
