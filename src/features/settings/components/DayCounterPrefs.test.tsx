import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ServicesProvider } from '../../../app/providers';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { DayCounterPrefs } from './DayCounterPrefs';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices();
});

afterEach(async () => {
  cleanup();
  await test.modules.refresh();
  await test.dispose();
});

const settingsChanges = async () => (await test.db.changes.toArray()).filter((c) => c.entity === 'settings').length;

describe('Day counter shows (AC28)', () => {
  it('both boxes start ticked; unticking writes settings.dayCounters once per toggle', async () => {
    render(
      <ServicesProvider services={test}>
        <DayCounterPrefs />
      </ServicesProvider>,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Day counter shows' })).toBeInTheDocument();
    const since = screen.getByRole('checkbox', { name: 'Days since surgery' });
    const home = screen.getByRole('checkbox', { name: 'Days at home' });
    await waitFor(() => expect(since).toBeEnabled());
    expect(since).toBeChecked();
    expect(home).toBeChecked();

    const before = await settingsChanges();
    await userEvent.click(since);
    await waitFor(async () => expect((await test.services.settings.get()).dayCounters).toEqual({ sinceSurgery: false, atHome: true }));
    expect(await settingsChanges()).toBe(before + 1);
    await waitFor(() => expect(since).not.toBeChecked());

    await userEvent.click(home);
    await waitFor(async () => expect((await test.services.settings.get()).dayCounters).toEqual({ sinceSurgery: false, atHome: false }));
    expect(await settingsChanges()).toBe(before + 2);
  });
});
