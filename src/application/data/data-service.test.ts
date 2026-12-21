// Spec 007 DataService.deleteAll (AC39, AC40; final review B-1): other open tabs are detected **before** the delete
// starts (nothing is touched, this tab keeps working); a delete that still gets blocked is reported as pending and the
// app reloads to /welcome when it completes; success reloads to /welcome.
import { describe, expect, it, vi } from 'vitest';
import { DataService, DeletePendingError, OtherTabsOpenError } from './data-service';

const deps = (overrides: Partial<ConstructorParameters<typeof DataService>[0]> = {}) => ({
  othersOpen: vi.fn(async () => false),
  reset: vi.fn(async () => ({ status: 'deleted' as const })),
  replaceLocation: vi.fn(),
  ...overrides,
});

describe('DataService.deleteAll', () => {
  it('resets, then replaces the location with /welcome', async () => {
    const d = deps();
    await new DataService(d).deleteAll();
    expect(d.reset).toHaveBeenCalledTimes(1);
    expect(d.replaceLocation).toHaveBeenCalledWith('/welcome');
  });

  it('other open tabs: rejects with OtherTabsOpenError and never starts the delete', async () => {
    const d = deps({ othersOpen: vi.fn(async () => true) });
    await expect(new DataService(d).deleteAll()).rejects.toBeInstanceOf(OtherTabsOpenError);
    expect(d.reset).not.toHaveBeenCalled();
    expect(d.replaceLocation).not.toHaveBeenCalled();
  });

  it('a delete blocked anyway: rejects with DeletePendingError, then reloads to /welcome when it completes', async () => {
    let finish: () => void = () => undefined;
    const done = new Promise<void>((resolve) => (finish = resolve));
    const d = deps({ reset: vi.fn(async () => ({ status: 'pending' as const, done })) });
    await expect(new DataService(d).deleteAll()).rejects.toBeInstanceOf(DeletePendingError);
    expect(d.replaceLocation).not.toHaveBeenCalled();
    finish();
    await vi.waitFor(() => expect(d.replaceLocation).toHaveBeenCalledWith('/welcome'));
  });
});
