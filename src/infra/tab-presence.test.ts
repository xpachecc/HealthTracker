// Final review B-1: "Delete all" first checks for other open HealthTracker tabs. Every app instance holds a shared Web
// Lock (still held by frozen background tabs) and answers a BroadcastChannel ping (fallback without Web Locks).
import { afterEach, describe, expect, it } from 'vitest';
import { TAB_LOCK_NAME, createTabPresence } from './tab-presence';

const opened: { close(): void }[] = [];
afterEach(() => {
  for (const presence of opened.splice(0)) presence.close();
});

function fakeLocks(heldByOthers: number) {
  const held: { name: string; mode: string }[] = Array.from({ length: heldByOthers }, () => ({
    name: TAB_LOCK_NAME,
    mode: 'shared',
  }));
  return {
    request: (name: string, options: { mode: string }, callback: () => Promise<void>) => {
      held.push({ name, mode: options.mode });
      void callback();
      return Promise.resolve();
    },
    query: async () => ({ held: [...held, { name: 'other-lock', mode: 'exclusive' }], pending: [] }),
  } as unknown as LockManager;
}

describe('tab presence', () => {
  it('Web Locks: another instance holding the shared lock counts as an open tab', async () => {
    const presence = createTabPresence({ locks: fakeLocks(1), channelName: `t-${crypto.randomUUID()}` });
    opened.push(presence);
    presence.register();
    expect(await presence.othersOpen()).toBe(true);
  });

  it('Web Locks: only this tab → no other tabs', async () => {
    const presence = createTabPresence({ locks: fakeLocks(0), channelName: `t-${crypto.randomUUID()}` });
    opened.push(presence);
    presence.register();
    expect(await presence.othersOpen()).toBe(false);
  });

  it('BroadcastChannel fallback: a registered instance answers the ping; alone there is no answer', async () => {
    const channelName = `t-${crypto.randomUUID()}`;
    const asking = createTabPresence({ locks: undefined, channelName, pingTimeoutMs: 100 });
    opened.push(asking);
    asking.register();
    expect(await asking.othersOpen()).toBe(false);

    const other = createTabPresence({ locks: undefined, channelName, pingTimeoutMs: 100 });
    opened.push(other);
    other.register();
    expect(await asking.othersOpen()).toBe(true);
  });

  it('without Web Locks or BroadcastChannel it cannot tell, and reports none', async () => {
    const presence = createTabPresence({ locks: undefined, channelName: undefined });
    expect(await presence.othersOpen()).toBe(false);
  });
});
