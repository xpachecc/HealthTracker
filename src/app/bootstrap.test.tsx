import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FixedClock } from '../test/utils/FixedClock';
import { bootstrap, type BootstrapResult } from './bootstrap';
import { stores } from '../db/versions/v1';

const env = { locale: 'en-US', appVersion: '0.0.0-test', flags: () => false };
const ids = { uuid: () => crypto.randomUUID() };
let result: BootstrapResult | undefined;
let container: HTMLElement;

async function start(opts: Parameters<typeof bootstrap>[1] = {}) {
  container = document.createElement('div');
  document.body.append(container);
  await act(async () => {
    result = await bootstrap(container, { clock: new FixedClock(), ids, env, ...opts });
  });
  return result as BootstrapResult;
}

afterEach(async () => {
  const current = result;
  result = undefined;
  if (current) act(() => current.root.unmount());
  container?.remove();
  if (current?.status === 'ready') {
    current.stop();
    current.db.close();
    await current.db.delete();
  }
});

describe('bootstrap (startup wiring)', () => {
  it('creates the "healthtracker" database at version 1 with the 16 tables on first open (AC9)', async () => {
    const started = await start();
    expect(started.status).toBe('ready');
    if (started.status !== 'ready') return;
    expect(started.db.name).toBe('healthtracker');
    expect(started.db.verno).toBe(1);
    expect(started.db.tables.map((table) => table.name).sort()).toEqual(Object.keys(stores).sort());
    expect(await started.db.settings.count()).toBe(1);
  });

  it('renders the app (first run lands on /welcome)', async () => {
    await start({ dbName: `test-bootstrap-${crypto.randomUUID()}` });
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome' })).toBeInTheDocument();
  });

  it('starts the lifecycle: app.started and network.online run reconcile (AC41)', async () => {
    const started = await start({ dbName: `test-bootstrap-${crypto.randomUUID()}` });
    if (started.status !== 'ready') throw new Error('not ready');
    const job = vi.fn();
    started.services.reconciler.register({ id: 'probe', moduleId: 'core', run: job });

    await waitFor(() => expect(job).toHaveBeenCalledWith('app.started'), { timeout: 2000 });
    window.dispatchEvent(new Event('online'));
    await waitFor(() => expect(job).toHaveBeenCalledWith('network.online'), { timeout: 2000 });
  });

  it('shows the storage-unavailable screen when IndexedDB is missing', async () => {
    const started = await start({ dbName: `test-bootstrap-${crypto.randomUUID()}`, dependencies: { indexedDB: undefined } });
    expect(started.status).toBe('storage_unavailable');
    expect(
      screen.getByText("This browser can't store data for the app. Try opening it from your home screen or another browser."),
    ).toBeInTheDocument();
  });

  it('shows the calm error fallback for other startup failures', async () => {
    const broken = {
      open: () => {
        throw new Error('boom');
      },
    } as unknown as IDBFactory;
    const started = await start({
      dbName: `test-bootstrap-${crypto.randomUUID()}`,
      dependencies: { indexedDB: broken, IDBKeyRange: globalThis.IDBKeyRange },
    });
    expect(started.status).toBe('failed');
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong. Your saved data is safe.');
  });
});
