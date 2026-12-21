// Spec 006 D3: T8 (AC8 sleep stepper, typed 0.25, Same as last), T9 (AC9 quality 1–4, tap again clears), T10 (AC10
// bowel section by module default), T11 (AC11 Bristol sheet without "Not sure"; bmCount 0 hides and clears it), AC12.
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FixedClock } from '../../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';

const NOW = '2026-10-25T01:30:00.000Z'; // Oct 24, 20:30 Chicago
const D = '2026-10-24';
let test: TestServices;

beforeEach(async () => {
  test = await createTestServices({ clock: new FixedClock(NOW, 'America/Chicago') });
  await test.services.profile.saveSetupStep('ostomy', { ostomy: 'none' });
  await test.services.profile.completeOnboarding();
  await test.modules.refresh();
});

afterEach(async () => {
  cleanup();
  await test.dispose();
});

const stored = () => test.repos.dailyHealth.getByLocalDate(D);
const open = async () => {
  renderApp(test, `/log/checkin/${D}`);
  await screen.findByRole('heading', { level: 1 });
};
const section = (name: string) => screen.getByRole('region', { name });

describe('T8 — sleep hours (AC8)', () => {
  it('starts unset; + steps by 0.5; Clear unsets', async () => {
    const user = userEvent.setup();
    await open();
    const sleep = section('Sleep');
    const hours = within(sleep).getByRole('textbox', { name: 'Hours' });
    expect(hours).toHaveValue('');
    await user.click(within(sleep).getByRole('button', { name: 'More: Hours' }));
    await user.click(within(sleep).getByRole('button', { name: 'More: Hours' }));
    expect(hours).toHaveValue('1');
    await user.click(within(sleep).getByRole('button', { name: 'Less: Hours' }));
    expect(hours).toHaveValue('0.5');
    await waitFor(async () => expect((await stored())?.sleepHours).toBe(0.5), { timeout: 2000 });
    await user.click(within(sleep).getByRole('button', { name: 'Clear' }));
    expect(hours).toHaveValue('');
  });

  it('typed values are kept to 0.25; other values show "Check the value" and are not saved', async () => {
    const user = userEvent.setup();
    await open();
    const hours = within(section('Sleep')).getByRole('textbox', { name: 'Hours' });
    await user.type(hours, '7.25');
    await user.tab();
    await waitFor(async () => expect((await stored())?.sleepHours).toBe(7.25), { timeout: 2000 });
    await user.clear(hours);
    await user.type(hours, '7.3');
    await user.tab();
    expect(screen.getByRole('alert')).toHaveTextContent('Check the value');
    await user.clear(hours);
    await user.type(hours, '25');
    await user.tab();
    expect(screen.getByRole('alert')).toHaveTextContent('Check the value');
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect((await stored())?.sleepHours).toBe(7.25);
  });

  it('"Same as last (7.5 h)" copies the most recent earlier value within 7 days', async () => {
    await test.services.dailyHealth.patch('2026-10-20', { sleepHours: 6 });
    await test.services.dailyHealth.patch('2026-10-22', { sleepHours: 7.5 });
    const user = userEvent.setup();
    await open();
    await user.click(await screen.findByRole('button', { name: 'Same as last (7.5 h)' }));
    expect(within(section('Sleep')).getByRole('textbox', { name: 'Hours' })).toHaveValue('7.5');
    await waitFor(async () => expect((await stored())?.sleepHours).toBe(7.5), { timeout: 2000 });
  });

  it('the chip is hidden with no value in the previous 7 days', async () => {
    await test.services.dailyHealth.patch('2026-10-16', { sleepHours: 8 });
    await open();
    expect(screen.queryByRole('button', { name: /Same as last/ })).toBeNull();
  });
});

describe('T9 — sleep quality (AC9)', () => {
  it('Good → 3; tapping it again clears', async () => {
    const user = userEvent.setup();
    await open();
    const quality = within(section('Sleep')).getByRole('group', { name: 'Quality' });
    expect(
      within(quality)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Poor', 'Fair', 'Good', 'Very good']);
    await user.click(within(quality).getByRole('button', { name: 'Good' }));
    expect(within(quality).getByRole('button', { name: /Good/, pressed: true })).toBeInTheDocument();
    await waitFor(async () => expect((await stored())?.sleepQuality).toBe(3), { timeout: 2000 });
    await user.click(within(quality).getByRole('button', { name: /Good/, pressed: true }));
    await waitFor(async () => expect(await stored()).toBeUndefined(), { timeout: 2000 });
  });
});

describe('T10 — bowel section by module default (AC10)', () => {
  it('profile without ostomy → Bowel section with its three questions, all unset', async () => {
    await open();
    const bowel = section('Bowel');
    expect(within(bowel).getByRole('group', { name: 'Bowel movements today' })).toHaveTextContent('–');
    expect(within(bowel).getByRole('button', { name: /Stool type \(most typical today\) Choose/ })).toBeInTheDocument();
    const gas = within(bowel).getByRole('group', { name: 'Passed gas?' });
    expect(
      within(gas)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Yes', 'No']);
    expect(within(gas).queryByRole('button', { pressed: true })).toBeNull();
  });

  it('profile with an ileostomy → no Bowel section', async () => {
    await test.services.profile.update({ ostomy: 'ileostomy', ostomyTemporary: false });
    await test.modules.refresh();
    await open();
    expect(screen.queryByRole('region', { name: 'Bowel' })).toBeNull();
  });

  it('AC12: Yes / No / unanswered → gasPassed true / false / absent', async () => {
    const user = userEvent.setup();
    await open();
    const gas = within(section('Bowel')).getByRole('group', { name: 'Passed gas?' });
    await user.click(within(gas).getByRole('button', { name: 'No' }));
    await waitFor(async () => expect((await stored())?.gasPassed).toBe(false), { timeout: 2000 });
    await user.click(within(gas).getByRole('button', { name: 'Yes' }));
    await waitFor(async () => expect((await stored())?.gasPassed).toBe(true), { timeout: 2000 });
    await user.click(within(gas).getByRole('button', { name: /Yes/, pressed: true }));
    await waitFor(async () => expect(await stored()).toBeUndefined(), { timeout: 2000 });
  });
});

describe('T11 — stool type (AC11)', () => {
  it('the sheet lists types 1–7 with descriptions and no "Not sure"; choosing saves the type', async () => {
    const user = userEvent.setup();
    await open();
    const bowel = section('Bowel');
    await user.click(within(bowel).getByRole('button', { name: 'More: Bowel movements today' }));
    await user.click(within(bowel).getByRole('button', { name: /Stool type/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Stool type (most typical today)' });
    const options = within(sheet).getAllByRole('radio');
    expect(options.map((o) => o.textContent)).toEqual([
      'Type 1 — Separate hard lumps',
      'Type 2 — Lumpy and sausage-shaped',
      'Type 3 — Sausage-shaped with cracks',
      'Type 4 — Smooth, soft, sausage-shaped',
      'Type 5 — Soft blobs with clear edges',
      'Type 6 — Mushy, fluffy pieces',
      'Type 7 — Watery, no solid pieces',
    ]);
    expect(within(sheet).queryByText(/not sure/i)).toBeNull();
    await user.click(options[3] as HTMLElement);
    await waitFor(async () => expect(await stored()).toMatchObject({ bmCount: 1, bristolType: 4 }), { timeout: 2000 });
    expect(within(bowel).getByRole('button', { name: /Type 4 — Smooth, soft, sausage-shaped/ })).toBeInTheDocument();
  });

  it('bmCount 0 hides the stool type and clears a stored one', async () => {
    await test.services.dailyHealth.patch(D, { bmCount: 1, bristolType: 4, overall: 5 });
    const user = userEvent.setup();
    await open();
    await user.click(screen.getByRole('button', { name: /^Bowel · .*, edit$/ }));
    const bowel = section('Bowel');
    await user.click(within(bowel).getByRole('button', { name: 'Less: Bowel movements today' }));
    expect(within(bowel).queryByRole('button', { name: /Stool type/ })).toBeNull();
    await waitFor(async () => expect(await stored()).toMatchObject({ bmCount: 0 }), { timeout: 2000 });
    expect((await stored())?.bristolType).toBeUndefined();
  });
});
