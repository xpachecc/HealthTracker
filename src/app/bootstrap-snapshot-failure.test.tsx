import { act, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SnapshotFailedError } from '../db/errors';
import { FixedClock } from '../test/utils/FixedClock';
import { bootstrap, type BootstrapResult } from './bootstrap';

vi.mock('../db/open', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../db/open')>()),
  openDatabase: vi.fn(async () => {
    throw new SnapshotFailedError(1, { cause: new Error('quota') });
  }),
}));

let result: BootstrapResult | undefined;
afterEach(() => {
  const current = result;
  if (current) act(() => current.root.unmount());
});

describe('bootstrap — pre-migration snapshot failed (review 001 #2)', () => {
  it('renders the recovery screen with Export copy instead of the generic error', async () => {
    const container = document.createElement('div');
    document.body.append(container);
    await act(async () => {
      result = await bootstrap(container, {
        clock: new FixedClock(),
        ids: { uuid: () => crypto.randomUUID() },
        env: { locale: 'en-US', appVersion: '0.0.0-test', flags: () => false },
      });
    });
    expect(result?.status).toBe('upgrade_failed');
    expect(screen.getByText('Your data is safe. Export a copy.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export copy' })).toBeInTheDocument();
  });
});
