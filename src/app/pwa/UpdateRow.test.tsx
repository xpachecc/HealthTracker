import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { RegisterSWOptions } from 'vite-plugin-pwa/types';
import { createPwaUpdates } from './register';
import { UpdateRow } from './UpdateRow';

vi.mock('virtual:pwa-register', () => ({ registerSW: vi.fn(() => vi.fn()) }));

function setup() {
  let options: RegisterSWOptions = {};
  const updateSW = vi.fn(async () => undefined);
  const register = vi.fn((opts: RegisterSWOptions = {}) => {
    options = opts;
    return updateSW;
  });
  const updates = createPwaUpdates();
  updates.register(register);
  render(<UpdateRow updates={updates} />);
  return { updateSW, needRefresh: () => act(() => options.onNeedRefresh?.()), register };
}

describe('UpdateRow (AC30)', () => {
  it('registers the service worker with an onNeedRefresh handler and shows nothing until an update waits', () => {
    const { register } = setup();
    expect(register).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('An update is ready.')).toBeNull();
  });

  it('shows "An update is ready. [Restart app]" when a new worker is waiting, without reloading', () => {
    const { needRefresh, updateSW } = setup();
    needRefresh();
    expect(screen.getByRole('status')).toHaveTextContent('An update is ready.');
    expect(screen.getByRole('button', { name: 'Restart app' })).toBeInTheDocument();
    expect(updateSW).not.toHaveBeenCalled();
  });

  it('tapping Restart app calls updateSW(true)', async () => {
    const { needRefresh, updateSW } = setup();
    needRefresh();
    await userEvent.click(screen.getByRole('button', { name: 'Restart app' }));
    expect(updateSW).toHaveBeenCalledWith(true);
  });

  it('defaults to the virtual:pwa-register module', async () => {
    const { registerSW } = await import('virtual:pwa-register');
    createPwaUpdates().register();
    expect(registerSW).toHaveBeenCalledWith(expect.objectContaining({ onNeedRefresh: expect.any(Function) }));
  });
});
