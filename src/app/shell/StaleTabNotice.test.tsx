import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { HealthDb } from '../../db/database';
import { watchVersionChange, type StaleTabState } from '../../db/version-change';
import { stores } from '../../db/versions/v1';
import { StaleTabNotice } from './StaleTabNotice';

function fakeState() {
  let stale = false;
  const listeners = new Set<() => void>();
  const state: StaleTabState = {
    isStale: () => stale,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const flip = () => {
    stale = true;
    listeners.forEach((listener) => listener());
  };
  return { state, flip };
}

describe('StaleTabNotice (AC16 UI)', () => {
  it('appears when staleTab flips, with a Reload button', async () => {
    const { state, flip } = fakeState();
    const onReload = vi.fn();
    render(<StaleTabNotice state={state} onReload={onReload} />);
    expect(screen.queryByText('A newer version is open. Reload to continue.')).toBeNull();

    act(() => flip());
    expect(screen.getByRole('alertdialog')).toHaveTextContent('A newer version is open. Reload to continue.');
    await userEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it('appears when a newer version actually opens the database', async () => {
    const name = `test-stale-${crypto.randomUUID()}`;
    const older = new HealthDb(name);
    await older.open();
    render(<StaleTabNotice state={watchVersionChange(older)} onReload={() => undefined} />);

    const newer = new HealthDb(name);
    newer.version(2).stores({ ...stores, extra: 'id' });
    await act(() => newer.open());

    await waitFor(() => expect(screen.getByText('A newer version is open. Reload to continue.')).toBeInTheDocument());
    newer.close();
    await newer.delete();
  });
});
