// Spec 006 D5: T16 (AC16 weight), T17 (AC17 temperature), T18 (AC18 auto fluids, nothing stored), T19 UI part (AC19
// override and reset), AC20 later drink, T21 (AC21 notes limit).
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { MealItem } from '../../../domain/schemas/meal';
import { buildMealItem } from '../../../test/factories/meal';
import { FixedClock } from '../../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';

const NOW = '2026-10-25T01:30:00.000Z'; // Oct 24, 20:30 Chicago
const D = '2026-10-24';
let test: TestServices;

beforeEach(async () => {
  test = await createTestServices({ clock: new FixedClock(NOW, 'America/Chicago') });
  await test.services.profile.completeOnboarding();
  const units = (await test.repos.settings.get()).units;
  await test.services.settings.update({ units: { ...units, weight: 'kg', temperature: 'c', fluid: 'ml' } });
});

afterEach(async () => {
  cleanup();
  await test.dispose();
});

const stored = () => test.repos.dailyHealth.getByLocalDate(D);
const open = async () => {
  renderApp(test, `/log/checkin/${D}`);
  await screen.findByRole('heading', { level: 1 });
  // Body and Fluids render once settings and the day's meals have loaded.
  await screen.findByRole('textbox', { name: 'Weight' });
};
const region = (name: string) => screen.getByRole('region', { name });

async function drink(items: Partial<MealItem>[], eatenAt = '2026-10-24T15:00:00.000Z') {
  await test.repos.meals.put({
    id: crypto.randomUUID(),
    eatenAt,
    mealType: 'drink',
    items: items.map((item) => buildMealItem({ id: crypto.randomUUID(), isFluid: true, ...item })),
  });
}

/** Spec 004 B11 style: 5 fluid items totalling 900 ml, plus one fluid item without a volume. */
async function fiveDrinks() {
  await drink([
    { unit: 'cup', quantity: 1 },
    { unit: 'ml', quantity: 320 },
  ]);
  await drink([{ unit: 'tbsp', quantity: 4 }]);
  await drink([{ unit: 'ml', quantity: 300, percentEaten: 50 }]);
  await drink([
    { unit: 'piece', quantity: 2, mlPerUnit: 65 },
    { unit: 'piece', quantity: 1, foodName: 'Ice pop' },
  ]);
}

describe('T16 — weight (AC16)', () => {
  it('decimal with kg default; "last" hint from an earlier day, never prefilled', async () => {
    await test.services.dailyHealth.patch('2026-10-20', { weight: { value: 68.2, unit: 'kg' } });
    const user = userEvent.setup();
    await open();
    const body = region('Body');
    const weight = within(body).getByRole('textbox', { name: 'Weight' });
    expect(weight).toHaveValue('');
    expect(weight).toHaveAccessibleDescription('last: 68.2 kg');
    expect(
      within(within(body).getByRole('radiogroup', { name: 'Weight unit' })).getByRole('radio', { name: 'kg' }),
    ).toBeChecked();
    await user.type(weight, '67.9');
    await user.tab();
    await waitFor(async () => expect((await stored())?.weight).toEqual({ value: 67.9, unit: 'kg' }), { timeout: 2000 });
  });

  it('lb unit stores lb as entered; out of range shows "Check the value" and is not saved', async () => {
    const user = userEvent.setup();
    await open();
    const body = region('Body');
    const weight = within(body).getByRole('textbox', { name: 'Weight' });
    await user.type(weight, '19.9');
    await user.tab();
    expect(within(body).getByRole('alert')).toHaveTextContent('Check the value');
    await user.click(
      within(within(body).getByRole('radiogroup', { name: 'Weight unit' })).getByRole('radio', { name: 'lb' }),
    );
    // 19.9 lb is still out of range.
    expect(within(body).getByRole('alert')).toHaveTextContent('Check the value');
    await user.clear(weight);
    await user.type(weight, '150.4');
    await user.tab();
    await waitFor(async () => expect((await stored())?.weight).toEqual({ value: 150.4, unit: 'lb' }), {
      timeout: 2000,
    });
    expect(within(body).queryByRole('alert')).toBeNull();
  });

  it('default unit follows settings (lb)', async () => {
    const units = (await test.repos.settings.get()).units;
    await test.services.settings.update({ units: { ...units, weight: 'lb' } });
    await open();
    expect(
      within(within(region('Body')).getByRole('radiogroup', { name: 'Weight unit' })).getByRole('radio', {
        name: 'lb',
      }),
    ).toBeChecked();
  });
});

describe('T17 — temperature (AC17)', () => {
  it('°C default; 38.3 saved as entered; 33.9 °C rejected', async () => {
    const user = userEvent.setup();
    await open();
    const body = region('Body');
    const temperature = within(body).getByRole('textbox', { name: 'Temperature' });
    await user.type(temperature, '33.9');
    await user.tab();
    expect(within(body).getByRole('alert')).toHaveTextContent('Check the value');
    await user.clear(temperature);
    await user.type(temperature, '38.3');
    await user.tab();
    await waitFor(async () => expect((await stored())?.temperature).toEqual({ value: 38.3, unit: 'c' }), {
      timeout: 2000,
    });
  });

  it('°F: 109.4 accepted, 109.5 rejected, nothing saved for it', async () => {
    const user = userEvent.setup();
    await open();
    const body = region('Body');
    await user.click(
      within(within(body).getByRole('radiogroup', { name: 'Temperature unit' })).getByRole('radio', { name: '°F' }),
    );
    const temperature = within(body).getByRole('textbox', { name: 'Temperature' });
    await user.type(temperature, '109.5');
    await user.tab();
    expect(within(body).getByRole('alert')).toHaveTextContent('Check the value');
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(await stored()).toBeUndefined();
    await user.clear(temperature);
    await user.type(temperature, '109.4');
    await user.tab();
    await waitFor(async () => expect((await stored())?.temperature).toEqual({ value: 109.4, unit: 'f' }), {
      timeout: 2000,
    });
  });
});

describe('T18 / T19 — fluids (AC18–AC20)', () => {
  it('T18: "900 ml from 5 drinks [Edit]" and the not-counted line; nothing is stored', async () => {
    await fiveDrinks();
    await open();
    const fluids = region('Fluids');
    expect(await within(fluids).findByText('900 ml from 5 drinks')).toBeInTheDocument();
    expect(within(fluids).getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(within(fluids).getByText('1 item not counted (no volume)')).toBeInTheDocument();
    expect(await test.db.dailyHealth.count()).toBe(0);
  });

  it('T19: Edit 1,200 → override stored; "edited (auto: 900 ml)"; Reset removes it', async () => {
    await fiveDrinks();
    const user = userEvent.setup();
    await open();
    const fluids = region('Fluids');
    await user.click(await within(fluids).findByRole('button', { name: 'Edit' }));
    const input = within(fluids).getByRole('textbox', { name: 'Fluids today (ml)' });
    expect(input).toHaveValue('900');
    await user.clear(input);
    await user.type(input, '1200');
    await user.click(within(fluids).getByRole('button', { name: 'Use this total' }));
    expect(await within(fluids).findByText('1,200 ml · edited (auto: 900 ml)')).toBeInTheDocument();
    await waitFor(async () => expect((await stored())?.fluidMlOverride).toBe(1200), { timeout: 2000 });
    await user.click(within(fluids).getByRole('button', { name: 'Reset to auto' }));
    expect(await within(fluids).findByText('900 ml from 5 drinks')).toBeInTheDocument();
    await waitFor(async () => expect(await stored()).toBeUndefined(), { timeout: 2000 });
  });

  it('AC20: a later drink updates the auto figure; the override stays', async () => {
    await fiveDrinks();
    await test.services.dailyHealth.patch(D, { fluidMlOverride: 1200 });
    await open();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Fluids · 1,200 ml · edited, edit' }));
    expect(within(region('Fluids')).getByText('1,200 ml · edited (auto: 900 ml)')).toBeInTheDocument();
    await drink([{ unit: 'ml', quantity: 250 }], '2026-10-24T23:00:00.000Z');
    expect(await within(region('Fluids')).findByText('1,200 ml · edited (auto: 1,150 ml)')).toBeInTheDocument();
  });

  it('fl oz users enter the override in fl oz; stored as integer ml', async () => {
    const units = (await test.repos.settings.get()).units;
    await test.services.settings.update({ units: { ...units, fluid: 'fl_oz' } });
    const user = userEvent.setup();
    await open();
    const fluids = region('Fluids');
    await user.click(await within(fluids).findByRole('button', { name: 'Edit' }));
    const input = within(fluids).getByRole('textbox', { name: 'Fluids today (fl oz)' });
    await user.clear(input);
    await user.type(input, '40');
    await user.click(within(fluids).getByRole('button', { name: 'Use this total' }));
    await waitFor(async () => expect((await stored())?.fluidMlOverride).toBe(1183), { timeout: 2000 });
  });

  it('more than 10,000 ml shows "Check the value"', async () => {
    const user = userEvent.setup();
    await open();
    const fluids = region('Fluids');
    await user.click(await within(fluids).findByRole('button', { name: 'Edit' }));
    const input = within(fluids).getByRole('textbox', { name: 'Fluids today (ml)' });
    await user.clear(input);
    await user.type(input, '10001');
    await user.click(within(fluids).getByRole('button', { name: 'Use this total' }));
    expect(within(fluids).getByRole('alert')).toHaveTextContent('Check the value');
  });
});

describe('T21 — notes (AC21)', () => {
  it('saves up to 2,000 characters; the field accepts no more', async () => {
    await open();
    const notes = within(region('Notes')).getByRole('textbox', { name: 'Notes' });
    expect(notes).toHaveAttribute('maxLength', '2000');
    const user = userEvent.setup();
    await user.click(notes);
    await user.paste('n'.repeat(2005));
    expect((notes as HTMLTextAreaElement).value).toHaveLength(2000);
    await waitFor(async () => expect((await stored())?.notes).toHaveLength(2000), { timeout: 2000 });
  });

  it('a trailing space survives the autosave while typing', async () => {
    const user = userEvent.setup();
    await open();
    const notes = within(region('Notes')).getByRole('textbox', { name: 'Notes' });
    await user.type(notes, 'Felt ok ');
    await new Promise((resolve) => setTimeout(resolve, 700));
    await user.type(notes, 'today');
    expect(notes).toHaveValue('Felt ok today');
    await waitFor(async () => expect((await stored())?.notes).toBe('Felt ok today'), { timeout: 2000 });
  });
});
