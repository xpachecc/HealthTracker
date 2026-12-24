// Spec 006 D4: T13 (AC13 fields → ostomyOutput codes), T14 (AC14 both modules; past rows unchanged), AC15 volume in
// fl oz → 296 ml and shown back as 10 fl oz.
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
  await test.services.profile.saveSetupStep('ostomy', { ostomy: 'ileostomy', ostomyTemporary: true });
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

describe('T13 — ostomy output (AC13)', () => {
  it('replaces Bowel; fields map to emptyings, consistency codes and the shared gasPassed', async () => {
    const user = userEvent.setup();
    await open();
    expect(screen.queryByRole('region', { name: 'Bowel' })).toBeNull();
    const ostomy = screen.getByRole('region', { name: 'Ostomy output' });
    expect(within(ostomy).getByRole('group', { name: 'Bag emptied' })).toHaveTextContent('–');
    const output = within(ostomy).getByRole('group', { name: 'Output' });
    expect(
      within(output)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Watery', 'Thick liquid', 'Paste-like', 'Formed']);
    await user.click(within(ostomy).getByRole('button', { name: 'More: Bag emptied' }));
    await user.click(within(ostomy).getByRole('button', { name: 'More: Bag emptied' }));
    await user.click(within(output).getByRole('button', { name: 'Watery' }));
    await user.click(
      within(within(ostomy).getByRole('group', { name: 'Passed gas?' })).getByRole('button', { name: 'No' }),
    );
    await waitFor(
      async () =>
        expect(await stored()).toMatchObject({
          ostomyOutput: { emptyings: 2, consistency: 'liquid' },
          gasPassed: false,
        }),
      { timeout: 2000 },
    );
    await user.click(within(output).getByRole('button', { name: /Watery/, pressed: true }));
    await user.click(within(output).getByRole('button', { name: 'Thick liquid' }));
    await waitFor(async () => expect((await stored())?.ostomyOutput?.consistency).toBe('thick_liquid'), {
      timeout: 2000,
    });
  });

  it('clearing every ostomy field drops ostomyOutput', async () => {
    await test.services.dailyHealth.patch(D, { ostomyOutput: { emptyings: 3 }, overall: 5 });
    const user = userEvent.setup();
    await open();
    await user.click(screen.getByRole('button', { name: /^Ostomy output · .*, edit$/ }));
    await user.click(
      within(screen.getByRole('region', { name: 'Ostomy output' })).getByRole('button', { name: 'Clear' }),
    );
    await waitFor(async () => expect((await stored())?.ostomyOutput).toBeUndefined(), { timeout: 2000 });
    expect((await stored())?.overall).toBe(5);
  });
});

describe('AC15 — volume in the user fluid unit', () => {
  it('10 fl oz → volumeMl 296, shown back as 10 fl oz', async () => {
    await test.services.settings.update({
      units: { ...(await test.repos.settings.get()).units, fluid: 'fl_oz' },
    });
    const user = userEvent.setup();
    await open();
    const volume = await screen.findByRole('textbox', { name: 'Volume (optional, fl oz)' });
    await user.type(volume, '10');
    await user.tab();
    await waitFor(async () => expect((await stored())?.ostomyOutput?.volumeMl).toBe(296), { timeout: 2000 });
    cleanup();
    await open();
    // The unit setting loads after the form, so the summary can say ml for a moment.
    await user.click(await screen.findByRole('button', { name: 'Ostomy output · 10 fl oz, edit' }));
    expect(screen.getByRole('textbox', { name: 'Volume (optional, fl oz)' })).toHaveValue('10');
  });

  it('more than 5,000 ml shows "Check the value" and is not saved', async () => {
    const user = userEvent.setup();
    await open();
    const volume = await screen.findByRole('textbox', { name: 'Volume (optional, ml)' });
    await user.type(volume, '5001');
    await user.tab();
    expect(screen.getByRole('alert')).toHaveTextContent('Check the value');
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(await stored()).toBeUndefined();
  });
});

describe('T14 — both modules (AC14)', () => {
  it('with bowel and ostomy enabled in Settings, both sections show, Bowel first', async () => {
    await test.services.settings.update({ modules: { bowel: true, ostomy: true } });
    await test.modules.refresh();
    await open();
    await screen.findByRole('heading', { level: 2, name: 'Notes' });
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(['How you feel', 'Sleep', 'Bowel', 'Ostomy output', 'Body', 'Fluids', 'Notes']);
  });

  it('a profile ostomy change changes only the sections; past rows stay as stored', async () => {
    const past = await test.services.dailyHealth.patch('2026-10-20', {
      ostomyOutput: { emptyings: 4, consistency: 'paste' },
      gasPassed: true,
    });
    await test.services.profile.update({ ostomy: 'none' });
    await test.modules.refresh();
    await open();
    expect(screen.getByRole('region', { name: 'Bowel' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Ostomy output' })).toBeNull();
    expect(await test.repos.dailyHealth.getByLocalDate('2026-10-20')).toEqual(past);
  });
});
