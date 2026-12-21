import Dexie from 'dexie';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HealthDb } from './database';
import { watchVersionChange } from './version-change';
import { stores } from './versions/v1';

let counter = 0;
const names: string[] = [];
afterEach(async () => {
  for (const name of names.splice(0)) await Dexie.delete(name);
});

describe('watchVersionChange (AC16 data side)', () => {
  it('closes the older connection and flags the tab stale when a newer version opens', async () => {
    const name = `test-versionchange-${counter++}`;
    names.push(name);
    const older = new HealthDb(name);
    await older.open();
    const state = watchVersionChange(older);
    const listener = vi.fn();
    state.subscribe(listener);
    expect(state.isStale()).toBe(false);

    const newer = new Dexie(name);
    newer.version(2).stores({ ...stores, extra: 'id' });
    await newer.open(); // would block forever if the older tab kept its connection

    expect(newer.verno).toBe(2);
    expect(older.isOpen()).toBe(false);
    expect(state.isStale()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    newer.close();
  });

  it('unsubscribe stops notifications', async () => {
    const name = `test-versionchange-${counter++}`;
    names.push(name);
    const older = new HealthDb(name);
    await older.open();
    const state = watchVersionChange(older);
    const listener = vi.fn();
    state.subscribe(listener)();

    const newer = new Dexie(name);
    newer.version(2).stores(stores);
    await newer.open();
    expect(listener).not.toHaveBeenCalled();
    expect(state.isStale()).toBe(true);
    newer.close();
  });
});
