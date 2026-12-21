import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ServicesProvider } from '../../app/providers';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import { Preferences } from './components/Preferences';
import { useTheme } from './hooks/useTheme';

let test: TestServices;
let systemDark = false;
const mediaListeners = new Set<() => void>();

beforeEach(async () => {
  test = await createTestServices({ locale: 'en-US' });
  systemDark = false;
  mediaListeners.clear();
  delete document.documentElement.dataset.theme;
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return query === '(prefers-color-scheme: dark)' && systemDark;
    },
    media: query,
    addEventListener: (_type: string, listener: () => void) => mediaListeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => mediaListeners.delete(listener),
  }));
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await test.dispose();
});

function ThemeHost() {
  useTheme();
  return null;
}

function renderPreferences() {
  render(
    <ServicesProvider services={test}>
      <MemoryRouter initialEntries={['/more/preferences']}>
        <ThemeHost />
        <Preferences />
      </MemoryRouter>
    </ServicesProvider>,
  );
}

const checked = (group: string) =>
  screen
    .getByRole('radiogroup', { name: group })
    .querySelector('[aria-checked="true"]')
    ?.textContent?.replace('✓ ', '');

describe('Preferences (AC25, AC26)', () => {
  it('shows the locale defaults (en-US: lb, °F, fl oz) and theme System', async () => {
    renderPreferences();
    await waitFor(() => expect(checked('Weight')).toBe('lb'));
    expect(checked('Temperature')).toBe('°F');
    expect(checked('Fluids')).toBe('fl oz');
    expect(checked('Theme')).toBe('System');
  });

  it.each([
    ['Weight', 'kg', { units: { weight: 'kg', temperature: 'f', fluid: 'fl_oz', distance: 'mi' } }],
    ['Temperature', '°C', { units: { weight: 'lb', temperature: 'c', fluid: 'fl_oz', distance: 'mi' } }],
    ['Fluids', 'ml', { units: { weight: 'lb', temperature: 'f', fluid: 'ml', distance: 'mi' } }],
    ['Theme', 'Dark', { theme: 'dark' }],
  ])('%s → %s calls SettingsService.update once and the UI reflects it', async (group, option, patch) => {
    const update = vi.spyOn(test.services.settings, 'update');
    renderPreferences();
    await waitFor(() => expect(checked('Weight')).toBe('lb'));
    const changesBefore = await test.db.changes.count();

    await userEvent.click(screen.getByRole('radio', { name: option }));

    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith(patch);
    await waitFor(() => expect(checked(group)).toBe(option));
    expect(await test.db.changes.count()).toBe(changesBefore + 1);
  });

  it('changing units writes only the settings row', async () => {
    renderPreferences();
    await waitFor(() => expect(checked('Weight')).toBe('lb'));
    const tables = ['profile', 'dietStageEntries', 'foods', 'meals', 'reactions', 'dailyHealth', 'exerciseSessions', 'goals', 'alerts'];
    const before = await Promise.all(tables.map((name) => test.db.table(name).count()));
    await userEvent.click(screen.getByRole('radio', { name: 'kg' }));
    await waitFor(() => expect(checked('Weight')).toBe('kg'));
    expect(await Promise.all(tables.map((name) => test.db.table(name).count()))).toEqual(before);
  });
});

describe('theme (AC27)', () => {
  it('System follows prefers-color-scheme, including live changes', async () => {
    systemDark = true;
    renderPreferences();
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('dark'));
    systemDark = false;
    mediaListeners.forEach((listener) => listener());
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('Light and Dark override the system setting', async () => {
    systemDark = true;
    renderPreferences();
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('dark'));
    await userEvent.click(screen.getByRole('radio', { name: 'Light' }));
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('light'));
    systemDark = false;
    await userEvent.click(screen.getByRole('radio', { name: 'Dark' }));
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('dark'));
  });
});
