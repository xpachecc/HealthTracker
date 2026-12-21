// TabPresence adapter (final review B-1). Every app instance holds a shared Web Lock for its whole life — locks stay
// held by frozen background tabs, which may not answer messages — and answers a BroadcastChannel ping (the fallback
// where Web Locks are missing). "Delete all" asks before starting an un-cancellable IndexedDB delete.
import type { TabPresence } from '../application/ports/tab-presence';

export const TAB_LOCK_NAME = 'healthtracker-open';
export const TAB_CHANNEL_NAME = 'healthtracker-tabs';
const PING_TIMEOUT_MS = 300;

export interface TabPresenceEnvironment {
  locks: Pick<LockManager, 'request' | 'query'> | undefined;
  channelName: string | undefined;
  pingTimeoutMs?: number;
}

type Message = { type: 'ping'; id: string; from: string } | { type: 'pong'; id: string };

const browserEnvironment = (): TabPresenceEnvironment => ({
  locks: globalThis.navigator?.locks,
  channelName: typeof BroadcastChannel === 'function' ? TAB_CHANNEL_NAME : undefined,
});

export function createTabPresence(env: TabPresenceEnvironment = browserEnvironment()): TabPresence & { close(): void } {
  let registered = false;
  let listener: BroadcastChannel | undefined;
  // A channel object also hears pings posted by another channel object of the same tab: skip our own.
  const instanceId = crypto.randomUUID();

  const pingOthers = (channelName: string, timeoutMs: number) =>
    new Promise<boolean>((resolve) => {
      const channel = new BroadcastChannel(channelName);
      const id = crypto.randomUUID();
      const finish = (answer: boolean) => {
        clearTimeout(timer);
        channel.close();
        resolve(answer);
      };
      const timer = setTimeout(() => finish(false), timeoutMs);
      channel.onmessage = (event: MessageEvent<Message>) => {
        if (event.data.type === 'pong' && event.data.id === id) finish(true);
      };
      channel.postMessage({ type: 'ping', id, from: instanceId } satisfies Message);
    });

  return {
    register() {
      if (registered) return;
      registered = true;
      // Never released: the lock is dropped when the tab closes.
      void env.locks?.request(TAB_LOCK_NAME, { mode: 'shared' }, () => new Promise<void>(() => undefined));
      if (env.channelName !== undefined) {
        listener = new BroadcastChannel(env.channelName);
        listener.onmessage = (event: MessageEvent<Message>) => {
          if (event.data.type === 'ping' && event.data.from !== instanceId)
            listener?.postMessage({ type: 'pong', id: event.data.id } satisfies Message);
        };
      }
    },
    async othersOpen() {
      if (env.locks !== undefined) {
        const { held = [] } = await env.locks.query();
        const holders = held.filter((lock) => lock.name === TAB_LOCK_NAME).length;
        return holders > (registered ? 1 : 0);
      }
      if (env.channelName !== undefined) return pingOthers(env.channelName, env.pingTimeoutMs ?? PING_TIMEOUT_MS);
      return false;
    },
    close() {
      listener?.close();
      listener = undefined;
    },
  };
}
