import { describe, expect, it, vi } from 'vitest';
import { createStoragePersist } from './storage-persist';

describe('storage-persist adapter (AC31 infra)', () => {
  it('calls navigator.storage.persist() once across two requests and stores the result', async () => {
    const storage = { persist: vi.fn(async () => true), persisted: vi.fn(async () => true) };
    const recordResult = vi.fn(async () => undefined);
    const adapter = createStoragePersist({ storage, recordResult });

    expect(await adapter.request()).toBe(true);
    expect(await adapter.request()).toBe(true);

    expect(storage.persist).toHaveBeenCalledTimes(1);
    expect(recordResult).toHaveBeenCalledTimes(1);
    expect(recordResult).toHaveBeenCalledWith(true);
  });

  it('stores a denied request as false', async () => {
    const recordResult = vi.fn(async () => undefined);
    const adapter = createStoragePersist({ storage: { persist: async () => false }, recordResult });
    expect(await adapter.request()).toBe(false);
    expect(recordResult).toHaveBeenCalledWith(false);
  });

  it('persisted() reads navigator.storage.persisted()', async () => {
    const adapter = createStoragePersist({ storage: { persisted: async () => false }, recordResult: async () => undefined });
    expect(await adapter.persisted()).toBe(false);
    const granted = createStoragePersist({ storage: { persisted: async () => true }, recordResult: async () => undefined });
    expect(await granted.persisted()).toBe(true);
  });

  it('is safe when the API is missing', async () => {
    const recordResult = vi.fn(async () => undefined);
    const adapter = createStoragePersist({ storage: {}, recordResult });
    expect(await adapter.request()).toBe(false);
    expect(await adapter.persisted()).toBe(false);
    expect(recordResult).not.toHaveBeenCalled();

    const noStorage = createStoragePersist({ storage: undefined, recordResult });
    expect(await noStorage.request()).toBe(false);
  });
});
