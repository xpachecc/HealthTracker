import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import { App } from '../App';

// Spec 015 FR-3 and FR-4: the theme button and the avatar menu in the header.
let test: TestServices;

beforeEach(async () => {
  test = await createTestServices();
  await test.services.profile.completeOnboarding();
  window.history.replaceState(null, '', '/today');
});

afterEach(async () => {
  cleanup();
  delete document.documentElement.dataset.theme;
  await test.dispose();
});

const savedTheme = async () => (await test.repos.settings.get()).theme;

describe('theme button', () => {
  it.each([
    ['system', 'Switch to dark mode', 'dark'],
    ['light', 'Switch to dark mode', 'dark'],
    ['dark', 'Switch to light mode', 'light'],
  ] as const)('from %s it offers "%s" and saves %s', async (theme, name, next) => {
    await test.services.settings.update({ theme });
    render(<App services={test} />);
    await userEvent.click(await screen.findByRole('button', { name }));
    await waitFor(async () => expect(await savedTheme()).toBe(next));
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe(next));
    // The button then offers the way back.
    expect(
      await screen.findByRole('button', { name: next === 'dark' ? 'Switch to light mode' : 'Switch to dark mode' }),
    ).toBeInTheDocument();
  });
});

describe('avatar menu', () => {
  it('lists the four places; Escape closes it and focus returns to the avatar', async () => {
    render(<App services={test} />);
    const avatar = await screen.findByRole('button', { name: 'Profile and settings' });
    await userEvent.click(avatar);
    const menu = screen.getByRole('dialog', { name: 'Profile and settings' });
    expect(
      within(menu)
        .getAllByRole('link')
        .map((link) => [link.textContent, link.getAttribute('href')]),
    ).toEqual([
      ['Your profile', '/more/profile'],
      ['Preferences', '/more/preferences'],
      ['Care team', '/more/care-team'],
      ['Your data', '/more/data'],
    ]);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(avatar).toHaveFocus();
  });

  it('opens a screen and closes, and Back returns to where it was opened', async () => {
    render(<App services={test} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Profile and settings' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('link', { name: 'Preferences' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Preferences' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument();
  });
});
